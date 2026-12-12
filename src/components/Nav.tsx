import { newTab } from "@/lib/links";
import { ui } from "@/ui-text";
import { NAV_SHEET, NavMenu } from "./NavMenu";

type NavProps = { name: string; sections: { id: string; n: string; title: string }[] };

/** The resume, linked from both lists. A route handler that redirects to the PDF, not a page, so it needs a full load. */
const Resume = ({ children = ui.resume }: { children?: React.ReactNode }) => (
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a href="/resume" {...newTab}>
        {children}
    </a>
);

const Numeral = ({ n }: { n: string }) => <span className="label-s">{n}.</span>;

/** The fixed nav: the name and every section on the large layout, a menu of them on the small one. */
export const Nav = ({ name, sections }: NavProps) => (
    <>
        <header className="nav">
            <a href="#top">{name}</a>
            <nav aria-label={ui.nav.sections}>
                {sections.map(({ id, title }) => (
                    <a key={id} href={`#${id}`}>
                        {title}
                    </a>
                ))}
                <a href="#hi">{ui.nav.sayHi}</a>
                <Resume />
            </nav>
            <NavMenu />
        </header>
        {/* The small layout's section menu, read like a programme. Outside the header, so its links are a separate
            list from the nav's own. Closed, it's hidden from everyone. */}
        <div id={NAV_SHEET} popover="auto" className="nav-sheet">
            <nav aria-label={ui.nav.sections}>
                <ol>
                    {[...sections, { id: "hi", n: ui.nav.sayHiN, title: ui.nav.sayHi }].map(({ id, n, title }) => (
                        <li key={id}>
                            <a href={`#${id}`}>
                                <Numeral n={n} />
                                {title}
                            </a>
                        </li>
                    ))}
                    <li>
                        <Resume>
                            <Numeral n={ui.nav.resumeN} />
                            {ui.resume}
                        </Resume>
                    </li>
                </ol>
            </nav>
        </div>
    </>
);
