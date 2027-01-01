import vm from "node:vm";
import { webcrypto } from "node:crypto";

export const COLORS = ["#FF0033", "#00C853", "#2979FF"];

export function shuffledColors() {
  return [COLORS[2], COLORS[0], COLORS[1]];
}

export function flipHexColor(value) {
  const last = value.slice(-1);
  return value.slice(0, -1) + (last === "0" ? "1" : "0");
}

export function extractScripts(html) {
  return [...html.matchAll(/<script(?:\s+id="tri-color-packet"\s+type="application\/json")?>([\s\S]*?)<\/script>/g)];
}

export async function executeExportPage(html, colors, options = {}) {
  const blocks = extractScripts(html);
  if (blocks.length !== 2) {
    throw new Error("Unexpected exported script tag count: " + blocks.length);
  }
  const handlers = new Map();
  const nodes = new Map();
  function makeNode(id) {
    return {
      id,
      value: "",
      textContent: "",
      className: "",
      style: { display: "" },
      classList: {
        add(name) {
          this[name] = true;
        },
        remove(name) {
          delete this[name];
        }
      },
      addEventListener(event, handler) {
        handlers.set(id + ":" + event, handler);
      }
    };
  }
  const documentStub = {
    getElementById(id) {
      if (!nodes.has(id)) {
        nodes.set(id, makeNode(id));
      }
      return nodes.get(id);
    },
    querySelectorAll(selector) {
      if (selector !== "[data-share-index]") {
        return [];
      }
      return (options.shares || []).map((share) => {
        const values = {
          ".share-color-one": share.colors?.[0] || "",
          ".share-color-two": share.colors?.[1] || "",
          ".share-color-three": share.colors?.[2] || "",
          ".share-passphrase": share.passphrase || "",
          ".share-card-code": share.cardCode || "",
          ".share-prf": share.prf || ""
        };
        return {
          getAttribute(name) {
            if (name === "data-share-index") {
              return String(share.index);
            }
            if (name === "data-passkey") {
              return share.passkey === true || share.prf !== undefined ? "true" : null;
            }
            if (name === "data-passkey-id") {
              return share.passkeyId ?? null;
            }
            return null;
          },
          querySelector(selectorName) {
            return { value: values[selectorName] ?? "" };
          }
        };
      });
    }
  };
  documentStub.getElementById("tri-color-packet").textContent = blocks[0][1];
  if (colors) {
    documentStub.getElementById("colorOne").value = colors[0];
    documentStub.getElementById("colorTwo").value = colors[1];
    documentStub.getElementById("colorThree").value = colors[2];
  }
  if (options.passphrase !== undefined) {
    documentStub.getElementById("passphrase").value = options.passphrase;
  }

  const context = {
    document: documentStub,
    crypto: webcrypto,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    ArrayBuffer,
    DataView,
    Buffer,
    console,
    setTimeout,
    clearTimeout,
    atob: (value) => Buffer.from(value, "base64").toString("binary")
  };
  vm.createContext(context);
  vm.runInContext(blocks[1][1], context);
  await handlers.get("decryptButton:click")();
  return {
    status: documentStub.getElementById("statusBox").textContent,
    output: documentStub.getElementById("outputBox").textContent
  };
}
