"use client";

import { useEffect, useState } from "react";
import { ui } from "@/ui-text";

/** The id of the section menu Nav.tsx renders, which this button opens. */
export const NAV_SHEET = "nav-sheet";

/**
 * The small layout's "menu" button, for when the nav's own links are hidden. It opens the section menu as a native
 * popover, so Escape and a tap outside close it, and focus comes back here. Picking a link closes it too, and
 * SmoothScroll.tsx still handles the scroll to the section.
 */
export const NavMenu = () => {
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const sheet = document.getElementById(NAV_SHEET)!;
        const controller = new AbortController();
        const { signal } = controller;
        sheet.addEventListener("toggle", (e) => setOpen((e as ToggleEvent).newState === "open"), { signal });
        sheet.addEventListener(
            "click",
            (e) => {
                if ((e.target as Element).closest("a")) sheet.hidePopover();
            },
            { signal },
        );
        return () => controller.abort();
    }, []);

    return (
        <button type="button" className="nav-menu" popoverTarget={NAV_SHEET}>
            {open ? ui.nav.close : ui.nav.menu}
        </button>
    );
};
