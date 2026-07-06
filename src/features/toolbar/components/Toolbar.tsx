import {
  Balloon,
  Bomb,
  Orbit,
  Fan,
  Hammer,
  MousePointer2,
  Waves,
  Tornado,
  CircleDot,
  type LucideIcon,
} from 'lucide-react';
import { useSceneStore } from '@/store/scene-store';
import { type ActiveTool, useUiStore } from '@/store/ui-store';
import { cn } from '@/shared/utils/cn';

const primaryTools: Array<{ tool: ActiveTool; label: string; icon: LucideIcon; extra?: string }> = [
  { tool: 'grab', label: 'Grab', icon: MousePointer2 },
  { tool: 'hammer', label: 'Hammer', icon: Hammer },
  { tool: 'tornado', label: 'Tornado', icon: Tornado },
  { tool: 'meteor', label: 'Meteor', icon: Orbit },
  { tool: 'blackhole', label: 'Black Hole', icon: CircleDot },
  { tool: 'balloon', label: 'Balloon', icon: Balloon, extra: 'tool-button-large' },
];

function ToolIconButton({
  active = false,
  icon: Icon,
  label,
  onClick,
  className = '',
}: {
  active?: boolean;
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn('tool-button group', active && 'tool-button-active', className)}
    >
      <Icon size={18} />
      <span className="tool-tip">{label}</span>
    </button>
  );
}

export function Toolbar() {
  const activeTool = useUiStore((state) => state.activeTool);
  const setActiveTool = useUiStore((state) => state.setActiveTool);
  const triggerEffect = useUiStore((state) => state.triggerEffect);
  const addObject = useSceneStore((state) => state.addObject);

  return (
    <aside className="fixed bottom-4 left-4 top-4 z-20 hidden lg:block">
      <div className="glass-panel flex h-full w-20 flex-col justify-between p-3">
        <div className="space-y-2">
          {primaryTools.map(({ tool, label, icon, extra }) => (
            <ToolIconButton
              key={tool}
              active={activeTool === tool}
              icon={icon}
              label={label}
              onClick={() => setActiveTool(tool)}
              className={extra}
            />
          ))}
        </div>
        <div className="space-y-2">
          <div className="mx-auto h-px w-10 bg-slate-300/60" />
          <ToolIconButton icon={Bomb} label="Bomb" onClick={() => addObject('bomb')} />
          <ToolIconButton icon={Fan} label="Fan" onClick={() => addObject('fan')} />
          <ToolIconButton
            icon={Waves}
            label="Quake"
            onClick={() => triggerEffect('quake')}
          />
        </div>
      </div>
    </aside>
  );
}
