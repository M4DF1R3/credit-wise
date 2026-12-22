import Link from "next/link";
import { Icon } from "./Icon";

/** The purple banner at the top of the dashboard. */
export default function WelcomeBanner({ tag, title, wave = false, body }: { tag: string; title: string; wave?: boolean; body: string }) {
  return (
    <section className="banner" aria-labelledby="banner-h">
      <div className="banner-stars" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <svg key={i} viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 0c1 8 4 11 12 12-8 1-11 4-12 12-1-8-4-11-12-12 8-1 11-4 12-12z" />
          </svg>
        ))}
      </div>
      <div className="banner-text">
        <span className="banner-tag">
          <Icon name="spark" size={13} /> {tag}
        </span>
        <h1 id="banner-h">
          {title} {wave && <span aria-hidden="true">👋</span>}
        </h1>
        <p>{body}</p>
      </div>
      <Link href="/upload" className="banner-action">
        <Icon name="upload" size={16} /> Upload statement
      </Link>
    </section>
  );
}
