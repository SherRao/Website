"use client";

import { useEffect, useState } from "react";
import type { NowPlaying } from "@/lib/spotify";
import { Wave } from "./artworks";
import { Followspot } from "./Followspot";
import { newTab } from "@/lib/links";
import { ui } from "@/ui-text";

const POLL_MS = 30_000;

/** Music i listen to: the track playing on Spotify right now, checked every 30s while the tab is visible. */
export const ListeningCard = ({ hint }: { hint: string }) => {
    const [track, setTrack] = useState<NowPlaying | null>(null);

    useEffect(() => {
        let timer: number | undefined;
        const controller = new AbortController();
        const load = async () => {
            try {
                const res = await fetch("/api/spotify/now-playing", { signal: controller.signal });
                setTrack(res.ok ? ((await res.json()) as NowPlaying | null) : null);
            } catch {
                if (!controller.signal.aborted) setTrack(null);
            }
        };
        const stop = () => window.clearInterval(timer);
        // Stops any poll already running first, so a repeated "visible" report never stacks a second one.
        const start = () => {
            stop();
            load();
            timer = window.setInterval(load, POLL_MS);
        };
        const onVisibility = () => (document.hidden ? stop() : start());

        if (!document.hidden) start();
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            stop();
            controller.abort();
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, []);

    const playing = track?.isPlaying ? track : null;

    return (
        <div className="card" data-span="2">
            <Followspot mood={playing ? "listening" : "sleep"} className="card-spot" />
            <span className="label-s">{ui.listening.label}</span>
            <h3>{ui.listening.title}</h3>
            {playing ? (
                <a className="now-track" href={playing.url} {...newTab}>
                    {/* Album art comes from Spotify's CDN; a plain img avoids adding it to next/image's allowed hosts. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {playing.albumArt ? <img src={playing.albumArt} alt="" width={52} height={52} /> : <span />}
                    <span>
                        <b>{playing.title}</b>
                        <span>{playing.artist}</span>
                    </span>
                </a>
            ) : (
                <p>{hint}</p>
            )}
            <Wave />
            <p aria-live="polite">{playing ? ui.listening.playing : ui.listening.idle}</p>
        </div>
    );
};
