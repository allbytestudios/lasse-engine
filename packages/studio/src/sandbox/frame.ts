import runner, { hash } from "../generated/runner";
import { closedPage } from "./closed-page";
import { parseFrameMessage, type FrameMessage, type RunRequest, type StudioMessage } from "./messages";

const STYLE = `html, body { height: 100%; margin: 0; background: #0d1628; }
body { display: grid; place-items: center; overflow: hidden; }
canvas { max-width: min(100vw, 75vh); }`;

export interface GameFrame {
  send(message: StudioMessage): void;
  destroy(): void;
}

/**
 * Runs a game with the learner's code in a new sandboxed frame. Without `allow-same-origin` the frame counts as a
 * foreign site: it cannot read the host page or its cookies, or use its login.
 */
export function runInFrame(
  parent: HTMLElement,
  request: RunRequest,
  onMessage: (message: Exclude<FrameMessage, { type: "ready" }>) => void,
): GameFrame {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.title = "Game";
  frame.srcdoc = closedPage({ script: runner, hash, style: STYLE });

  // "*" because a sandboxed frame has no origin to name.
  const send = (message: StudioMessage) => frame.contentWindow?.postMessage(message, "*");
  const listen = (event: MessageEvent) => {
    if (event.source !== frame.contentWindow) return;
    const message = parseFrameMessage(event.data);
    if (message?.type === "ready") send({ type: "run", ...request });
    else if (message) onMessage(message);
  };
  addEventListener("message", listen);
  parent.append(frame);

  return {
    send,
    destroy() {
      removeEventListener("message", listen);
      frame.remove();
    },
  };
}
