/**
 * The public site's fixed interface text: labels, headings, captions and accessible names that aren't edited
 * through the content store. Change the wording here; the components read it from this one object.
 */
export const ui = {
    resume: "resume",
    nav: {
        sections: "Sections",
        sayHi: "say hi",
        menu: "menu",
        close: "close",
        /** Numbered on from the chapters (i to v, in content): say hi is the sixth stop, the resume the seventh. */
        sayHiN: "vi",
        resumeN: "vii",
    },
    loader: {
        loading: "Loading",
        standby: "standby",
        go: "go",
        cue: "cue 1",
    },
    notFound: {
        title: (name: string) => `Page not found: ${name}`,
        cue: "cue 404",
        heading: "the lamp blew.",
        text: "there's nothing on this mark. the page you're after moved, or it was never on the cue sheet.",
        home: "back to the top",
    },
    home: {
        noArtwork: "no artwork yet",
        notOnView: "not yet on view",
        alsoBuilt: "also built",
        papersWritten: "papers written",
        alsoLed: "also led",
    },
    dayJob: {
        hover: "hover",
        tap: "tap",
        hold: "a name to hold the light on it",
        swing: "a name to swing the light onto it",
        count: (n: number, of: number) => `${n} of ${of}`,
        readStory: "read the story →",
        visit: (org: string) => `visit ${org} →`,
    },
    door: {
        heading: "say hi, and the house lights come up",
        elsewhere: "Elsewhere",
        credit: (name: string) => `designed and built by ${name}.`,
    },
    work: {
        visit: "visit ↗",
    },
    offHours: {
        stars: (rating: number) => `${rating} out of 5 stars`,
        comingSoon: "coming soon",
        more: "more ↗",
        making: { label: "in the band", title: "music i make" },
        photography: { label: "through the lens", title: "photography" },
        films: { label: "last watched", title: "films" },
        cooking: { label: "in the kitchen", title: "cooking" },
    },
    listening: {
        label: "on repeat",
        title: "music i listen to",
        playing: "playing now on spotify",
        idle: "not listening right now",
    },
    artworks: {
        tab: {
            label: "Tab settling a four-person trip: six payments become two",
            wordmark: "tab.",
            pairwise: "6 payments",
            withTab: "2 payments with tab",
        },
        kabo: {
            label: (score: number) => `Kabo scoring a karaoke line: ${score} out of 100`,
            caption: "pitch + lyrics",
        },
        sharedTaste: {
            label: "Two listeners joined by the two albums they both love",
            caption: "2 albums in common",
        },
        miniature: {
            label: (panels: number, lit: string) => `This page in miniature: ${panels} panels, with ${lit} lit`,
            caption: "you are here",
        },
    },
} as const;
