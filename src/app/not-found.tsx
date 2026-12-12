import type { Metadata } from "next";
import Link from "next/link";
import { Followspot } from "@/components/Followspot";
import { Loader } from "@/components/Loader";
import { PageMotion } from "@/components/PageMotion";
import { getName } from "@/content";
import { displayName } from "@/content/select";
import { ui } from "@/copy/ui";
// The site's layout doesn't wrap this page (it sits above the route groups), so it brings the site's styles itself.
import "./(site)/globals.css";

export const generateMetadata = async (): Promise<Metadata> => ({
    title: ui.notFound.title(displayName(await getName())),
});

/** The 404: the followspot's lamp has blown, so the stage is dark. */
const NotFound = async () => (
    <>
        <Loader name={await getName()} />
        <main className="panel lost">
            <div>
                <Followspot mood="out" className="lost-spot" />
                <p className="label-s">{ui.notFound.cue}</p>
                <h1 className="lost-title display">{ui.notFound.heading}</h1>
                <p className="lost-text">{ui.notFound.text}</p>
                <Link className="lost-home" href="/">
                    {ui.notFound.home}
                </Link>
            </div>
            <PageMotion />
        </main>
    </>
);

export default NotFound;
