"use client";

import { useEffect, useRef, useState } from "react";
import { latestStint, stintShort, stintsInOrder, yearRange } from "@/content/dates";
import type { Job } from "@/content/types";
import { linkTarget } from "@/lib/links";
import { SMALL_LAYOUT, withReducedMotion } from "@/lib/media";
import { ui } from "@/ui-text";
import { aimAt, Followspot, pivotOn, setAim } from "./Followspot";

/** How long the light stays on a name before walking on to the next, in ms. */
const DWELL = 5200;

/** Where a job's link goes: its story elsewhere on the page, or its site. */
const jobHref = (job: Job) => job.link ?? job.url;

/** The job's latest role. */
const role = (job: Job) => latestStint(job.stints).role;

/** The job's dates: one line per stint when it had several, otherwise its years. */
export const When = ({ job, inline = false }: { job: Job; inline?: boolean }) => (
    <span className={inline ? "when label-s inline" : "when label-s"}>
        {job.stints.length > 1
            ? stintsInOrder(job.stints).map((s, i) => <span key={i}>{stintShort(s)}</span>)
            : yearRange(job.stints)}
    </span>
);

/** The visit or read-the-story link for a job, if it has somewhere to go. */
const More = ({ job }: { job: Job }) => {
    const href = jobHref(job);
    if (!href) return null;
    return (
        <a className="more label-s" href={href} {...linkTarget(href)}>
            {href.startsWith("#") ? ui.dayJob.readStory : ui.dayJob.visit(job.org)}
        </a>
    );
};

/**
 * The light's walk down the list: moves on every DWELL ms unless held (the pointer or focus is in the panel). Never
 * walks with reduced motion, nor on the small layout, where every story already shows and there is no lamp.
 */
const useWalk = (count: number) => {
    const [active, setActive] = useState(0);
    const [held, setHeld] = useState(false);
    const [moving, setMoving] = useState(false);

    useEffect(
        () =>
            withReducedMotion((reduced) => {
                if (reduced) return () => {};
                const small = window.matchMedia(SMALL_LAYOUT);
                const sync = () => setMoving(!small.matches);
                sync();
                small.addEventListener("change", sync);
                return () => {
                    small.removeEventListener("change", sync);
                    setMoving(false);
                };
            }),
        [],
    );

    useEffect(() => {
        if (!moving || held || count < 2) return;
        const t = window.setTimeout(() => setActive((i) => (i + 1) % count), DWELL);
        return () => window.clearTimeout(t);
    }, [active, moving, held, count]);

    const hold = {
        onMouseEnter: () => setHeld(true),
        onMouseLeave: () => setHeld(false),
        onFocus: () => setHeld(true),
        onBlur: () => setHeld(false),
    };
    return { active, setActive, held, moving, hold };
};

/**
 * The day job as a cue sheet: the followspot stands by the list of names and lights one at a time, with its story
 * on the card beside them. The light walks down the list by itself, a bar under the lit name filling until it
 * moves on, so the names read as live before anyone touches them; hovering or focusing the panel holds it, and
 * hovering, focusing or clicking a name lights that one. On small screens there is no lamp or card, and every
 * job shows its role and line under its name. Every job's full text is in the list for screen readers and no-JS
 * either way: on the large layout the inline copies are only visually hidden.
 */
export const CueSheet = ({ jobs }: { jobs: Job[] }) => {
    const root = useRef<HTMLDivElement>(null);
    const spot = useRef<SVGSVGElement>(null);
    const { active, setActive, held, moving, hold } = useWalk(jobs.length);
    const job = jobs[active];

    // Turns the lamp so its beam's axis passes through the lit name's middle, reaching just past it.
    useEffect(() => {
        const svg = spot.current;
        const el = root.current;
        if (!svg || !el) return;
        const aim = () => {
            const name = el.querySelector<HTMLElement>(`[data-i="${active}"] .org`);
            if (!name || !svg.getClientRects().length) return;
            const r = name.getBoundingClientRect();
            const p = pivotOn(svg);
            const dx = r.left + r.width / 2 - p.x,
                dy = r.top + r.height / 2 - p.y;
            setAim(svg, aimAt(dx, dy, p.unit, { max: 80, stretch: 1.9, minReach: 0.3 }));
        };
        aim();
        // The list as well as the panel: a focused name's link opening under it moves the names below.
        const resize = new ResizeObserver(aim);
        resize.observe(el);
        el.querySelectorAll(".names").forEach((list) => resize.observe(list));
        document.fonts?.ready.then(aim);
        return () => resize.disconnect();
    }, [active]);

    const select = (i: number) => ({
        onMouseEnter: () => setActive(i),
        onFocus: () => setActive(i),
        onClick: () => setActive(i),
    });

    if (!job) return null;
    return (
        <div className="cue-sheet" ref={root} {...hold} style={{ "--dwell": `${DWELL}ms` } as React.CSSProperties}>
            <div className="booth">
                <Followspot ref={spot} mood={held || !moving ? "hi" : "cue"} className="sheet-spot" />
            </div>
            <p className="hint label-s">
                <span className="on-pointer">{ui.dayJob.hover}</span>
                <span className="on-touch">{ui.dayJob.tap}</span> {moving ? ui.dayJob.hold : ui.dayJob.swing}
            </p>
            <ol className="names">
                {jobs.map((j, i) => (
                    <li key={j.id} data-i={i} className={i === active ? "is-lit" : undefined}>
                        <button type="button" aria-pressed={i === active} {...select(i)}>
                            <span className="org">{j.org}</span>
                            <When job={j} />
                        </button>
                        {i === active && moving && (
                            <i
                                className="cue"
                                data-held={held || undefined}
                                key={`${active}-${held}`}
                                aria-hidden="true"
                            />
                        )}
                        <div className="inline-story">
                            <span className="title">{role(j)}</span>
                            <p className="line">{j.line}</p>
                            <More job={j} />
                        </div>
                    </li>
                ))}
            </ol>
            {/* The card stays put so screen readers hear its changes; only its contents swap, replaying the fade. It
                announces the newly lit job when a visitor picked it, not on every step of the walk. */}
            <article className="story" aria-live={held || !moving ? "polite" : "off"}>
                <div className="story-in" key={job.id}>
                    <span className="label-s">{ui.dayJob.count(active + 1, jobs.length)}</span>
                    <span className="org">{job.org}</span>
                    <span className="title">
                        {role(job)}, <When job={job} inline />
                    </span>
                    <p className="line">{job.line}</p>
                    <More job={job} />
                </div>
            </article>
        </div>
    );
};
