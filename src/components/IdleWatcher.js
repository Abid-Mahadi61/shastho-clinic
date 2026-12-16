"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { idleLogout, keepAlive } from "@/app/actions/auth";

const EVENTS = ["mousedown", "keydown", "scroll", "touchstart"];
const PING_EVERY_MS = 60_000;

/**
 * F1 idle timeout in the browser. After (timeout - warning) without activity a warning appears,
 * so unsaved work isn't lost silently; at the timeout the session is ended on the server.
 */
export default function IdleWatcher({ timeoutMinutes, warningSeconds }) {
  const router = useRouter();
  const [secondsLeft, setSecondsLeft] = useState(null);
  const lastActive = useRef(0);
  const lastPing = useRef(0);
  const warningShown = useRef(false);
  const ended = useRef(false);

  useEffect(() => {
    lastActive.current = Date.now();
    lastPing.current = Date.now();
    const timeoutMs = timeoutMinutes * 60_000;
    const warnAtMs = timeoutMs - warningSeconds * 1000;

    function onActivity() {
      // While the warning is open, only its button counts as "still here".
      if (warningShown.current || ended.current) return;
      lastActive.current = Date.now();
      if (Date.now() - lastPing.current > PING_EVERY_MS) {
        lastPing.current = Date.now();
        keepAlive().then((alive) => {
          if (!alive && !ended.current) {
            ended.current = true;
            router.replace("/login?reason=idle");
          }
        });
      }
    }

    const timer = setInterval(() => {
      if (ended.current) return;
      const idle = Date.now() - lastActive.current;
      if (idle >= timeoutMs) {
        ended.current = true;
        idleLogout();
      } else if (idle >= warnAtMs) {
        warningShown.current = true;
        setSecondsLeft(Math.ceil((timeoutMs - idle) / 1000));
      }
    }, 1000);

    EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    return () => {
      clearInterval(timer);
      EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
    };
  }, [timeoutMinutes, warningSeconds, router]);

  async function stay() {
    warningShown.current = false;
    lastActive.current = Date.now();
    lastPing.current = Date.now();
    setSecondsLeft(null);
    const alive = await keepAlive();
    if (!alive) router.replace("/login?reason=idle");
  }

  if (secondsLeft === null) return null;
  return (
    <div className="modal-backdrop">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="idle-title"
        aria-describedby="idle-text"
        className="card stack"
        data-testid="idle-warning"
        style={{ maxWidth: 420, padding: 28 }}
      >
        <h2 id="idle-title" style={{ fontSize: 20 }}>
          Are you still there?
        </h2>
        <p id="idle-text" style={{ margin: 0, lineHeight: 1.5 }}>
          You&apos;ll be signed out in <strong data-testid="idle-warning-seconds">{secondsLeft}</strong> seconds because
          of inactivity. Anything you haven&apos;t saved will be lost.
        </p>
        <button className="btn" type="button" onClick={stay} autoFocus data-testid="idle-stay-button">
          Stay signed in
        </button>
      </div>
    </div>
  );
}
