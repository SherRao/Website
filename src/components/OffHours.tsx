import type { Film, Panels, Placeholder } from "@/content/types";
import { ListeningCard } from "./ListeningCard";
import { newTab } from "@/lib/links";
import { ui } from "@/ui-text";

/** A film's rating as stars, read out as a whole. Letterboxd has no zero rating, so 0 means unrated and shows nothing. */
export const Stars = ({ rating }: { rating: number }) =>
    rating > 0 ? (
        <span className="stars" role="img" aria-label={ui.offHours.stars(rating)}>
            {"★".repeat(Math.floor(rating)) + (rating % 1 ? "½" : "")}
        </span>
    ) : null;

/** A placeholder's text: the hint, any children and a "coming soon" marker until it's filled in, then its details. */
const Filled = ({ item, children }: { item: Placeholder; children?: React.ReactNode }) =>
    item.needed ? (
        <>
            <p>{item.hint}</p>
            {children}
            <p>
                <span className="needed">{ui.offHours.comingSoon}</span>
            </p>
        </>
    ) : (
        <p>
            {item.details}
            {item.url && (
                <>
                    {" "}
                    <a href={item.url} {...newTab}>
                        {ui.offHours.more}
                    </a>
                </>
            )}
        </p>
    );

type OffHoursProps = { films: Film[]; offHours: Panels["offHours"]; letterboxd?: string };

export const OffHours = ({ films, offHours, letterboxd }: OffHoursProps) => (
    <div className="wall">
        <ListeningCard hint={offHours.listening.hint} />
        <div className="card" data-span="2">
            <span className="label-s">{ui.offHours.making.label}</span>
            <h3>{ui.offHours.making.title}</h3>
            <Filled item={offHours.making} />
        </div>
        <div className="card" data-span="2">
            <span className="label-s">{ui.offHours.photography.label}</span>
            <h3>{ui.offHours.photography.title}</h3>
            <Filled item={offHours.photography} />
        </div>
        <a className="card" data-span="3" href={letterboxd} {...newTab}>
            <span className="label-s">{ui.offHours.films.label}</span>
            <h3>{ui.offHours.films.title}</h3>
            <ul className="films">
                {films.slice(0, 8).map((f, i) => (
                    <li key={i}>
                        <span className="watched">
                            <span className="sr-only">watched </span>
                            {f.watched}
                        </span>
                        <span className="film">
                            {/* Only the name is cut short when the row is too narrow, so the year always shows. */}
                            <span className="film-title" title={f.title}>
                                {f.title}
                            </span>
                            {f.year > 0 && <small>’{String(f.year).slice(-2)}</small>}
                        </span>
                        <Stars rating={f.rating} />
                    </li>
                ))}
            </ul>
        </a>
        <div className="card" data-span="3">
            <span className="label-s">{ui.offHours.cooking.label}</span>
            <h3>{ui.offHours.cooking.title}</h3>
            <Filled item={offHours.cooking}>
                {offHours.cooking.prompts.length > 0 && <p>{offHours.cooking.prompts.join(", ")}</p>}
            </Filled>
        </div>
    </div>
);
