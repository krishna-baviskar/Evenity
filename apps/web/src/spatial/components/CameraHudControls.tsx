import type { CameraMode } from '../camera-math.ts';

export function CameraHudControls({
  mode,
  sections,
  activeSectionId,
  canEnterSeatView,
  previewVisible,
  onChangeMode,
  onSelectSection,
  onAdjustYaw,
  onReset,
  onTogglePreview,
}: {
  mode: CameraMode;
  sections: ReadonlyArray<{ id: string; label: string }>;
  activeSectionId?: string | undefined;
  canEnterSeatView: boolean;
  previewVisible: boolean;
  onChangeMode(mode: CameraMode): void;
  onSelectSection(sectionId: string): void;
  onAdjustYaw?: ((deltaRad: number) => void) | undefined;
  onReset(): void;
  onTogglePreview(): void;
}) {
  return (
    <div
      className="camera-hud-controls"
      role="toolbar"
      aria-label="3D camera controls"
    >
      <div className="camera-hud-row">
        <button
          type="button"
          className={
            mode === 'overview' ? 'camera-btn camera-btn-active' : 'camera-btn'
          }
          aria-pressed={mode === 'overview'}
          onClick={() => onChangeMode('overview')}
        >
          Overview
        </button>

        {sections.map((section) => {
          const active = mode === 'section' && activeSectionId === section.id;
          return (
            <button
              key={section.id}
              type="button"
              className={active ? 'camera-btn camera-btn-active' : 'camera-btn'}
              aria-pressed={active}
              onClick={() => {
                onSelectSection(section.id);
                onChangeMode('section');
              }}
            >
              {section.label}
            </button>
          );
        })}

        <button
          type="button"
          disabled={!canEnterSeatView}
          className={
            mode === 'seat' ? 'camera-btn camera-btn-active' : 'camera-btn'
          }
          aria-pressed={mode === 'seat'}
          onClick={() => onChangeMode('seat')}
        >
          First-person seat view
        </button>

        <button type="button" className="camera-btn" onClick={onReset}>
          Reset view
        </button>

        <button
          type="button"
          className="camera-btn"
          aria-pressed={previewVisible}
          onClick={onTogglePreview}
        >
          {previewVisible ? 'Hide live preview' : 'Show live preview'}
        </button>
      </div>

      {mode === 'seat' && onAdjustYaw && (
        <div
          className="camera-hud-row"
          role="group"
          aria-label="Seated head look"
        >
          <button
            type="button"
            className="camera-btn"
            onClick={() => onAdjustYaw(0.32)}
          >
            Look left
          </button>
          <button
            type="button"
            className="camera-btn"
            onClick={() => onAdjustYaw(0)}
          >
            Look stage centre
          </button>
          <button
            type="button"
            className="camera-btn"
            onClick={() => onAdjustYaw(-0.32)}
          >
            Look right
          </button>
        </div>
      )}
    </div>
  );
}
