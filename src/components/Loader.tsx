"use client";

import { useEffect, useRef, useState } from "react";
import { ui } from "@/ui-text";

/**
 * A stage cue that covers the page on first load: the cue light stands by while the line fills, turns to "go" at
 * 1.3s, then the screen lifts like a curtain at 1.5s. Plain CSS (motion.css), so it runs from first paint.
 *
 * Once the curtain is up, or skipped for reduced motion, the loader is hidden for good. Otherwise turning reduced
 * motion off later would take it from `display: none` back to a box, which restarts its animations: the curtain
 * would drop over the page and lift again.
 */
export const Loader = ({ name }: { name: string }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [done, setDone] = useState(false);

    useEffect(() => {
        let live = true;
        // Its own animation is the lift. Reduced motion has none to wait for, and turning it on mid-lift cancels the
        // lift, which rejects its promise; either way the curtain is up.
        Promise.allSettled(ref.current!.getAnimations().map((a) => a.finished)).then(() => live && setDone(true));
        return () => {
            live = false;
        };
    }, []);

    return (
        <div ref={ref} className="loader" role="status" aria-label={ui.loader.loading} hidden={done}>
            <div className="loader-in" aria-hidden="true">
                <div className="loader-row">
                    <span className="label-s loader-cue">
                        <i />
                        <span className="loader-word">
                            <span className="loader-standby">{ui.loader.standby}</span>
                            <span className="loader-go">{ui.loader.go}</span>
                        </span>
                    </span>
                    <span className="label-s loader-count" />
                </div>
                <div className="loader-line" />
                <div className="loader-row">
                    <span className="label-s">{name}</span>
                    <span className="label-s">{ui.loader.cue}</span>
                </div>
            </div>
        </div>
    );
};
