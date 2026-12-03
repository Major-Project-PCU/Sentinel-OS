import { Icon } from "../components/icons";
import type { ModuleMeta } from "../features/modules/moduleRegistry";

/** Placeholder for a module that is planned but not built yet. */
export function ModuleStub({ module }: { module: ModuleMeta }) {
  return (
    <section className="soon" aria-labelledby="soon-title">
      <div className="soon-icon" aria-hidden>
        <Icon name={module.icon} width={28} height={28} />
      </div>
      <div className="soon-body">
        {module.phase && <span className="soon-phase">{module.phase}</span>}
        <h2 id="soon-title" className="soon-title">
          {module.label} is on the way
        </h2>
        <p className="soon-lede">{module.description}</p>
        {module.highlights && module.highlights.length > 0 && (
          <>
            <h3 className="soon-subhead">What it will do</h3>
            <ul className="soon-list">
              {module.highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </>
        )}
        <p className="soon-note">
          Until then, nothing in this module runs and it has no access to your files or system.
        </p>
      </div>
    </section>
  );
}
