import { Icon } from "../components/icons";
import type { ModuleMeta } from "../features/modules/moduleRegistry";

export function ModuleStub({ module }: { module: ModuleMeta }) {
  return (
    <div className="stub">
      <div className="stub-icon">
        <Icon name={module.icon} width={26} height={26} />
      </div>
      <p className="stub-body">{module.description}</p>
      {module.phase && <span className="stub-phase">{module.phase}</span>}
    </div>
  );
}
