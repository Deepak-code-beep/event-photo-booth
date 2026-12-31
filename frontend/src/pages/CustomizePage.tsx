import { useRef } from 'react';
import { BoothButton } from '../components/BoothButton';
import { ScreenShell } from '../components/ScreenShell';
import { BORDERS } from '../data/borders';
import { resolveAssetUrl } from '../lib/compose';
import type {
  BorderDefinition,
  PhotoFilter,
} from '../types';

interface CustomizePageProps {
  photo: string;
  selected: BorderDefinition;

  zoom: number;
  positionX: number;
  positionY: number;
  filter: PhotoFilter;

  onSelect: (border: BorderDefinition) => void;
  onZoomChange: (value: number) => void;
  onPositionChange: (x: number, y: number) => void;
  onFilterChange: (filter: PhotoFilter) => void;

  onConfirm: () => void;
  onRetake: () => void;
}

const FILTERS: {
  id: PhotoFilter;
  label: string;
}[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'bw', label: 'B&W' },
  { id: 'retro80s', label: 'Retro' },
  { id: 'vintage', label: 'Vintage' },
  { id: 'warm', label: 'Warm' },
  { id: 'cool', label: 'Cool' },
  { id: 'cinematic', label: 'Cinema' },
  { id: 'noir', label: 'Noir' },
];

function filterCSS(filter: PhotoFilter): string {
  switch (filter) {
    case 'bw':
      return 'grayscale(1)';

    case 'retro80s':
      return 'sepia(.3) saturate(1.45) contrast(1.08) brightness(1.04)';

    case 'vintage':
      return 'sepia(.65) saturate(.8) contrast(.95) brightness(1.03)';

    case 'warm':
      return 'sepia(.18) saturate(1.3) contrast(1.04) brightness(1.03)';

    case 'cool':
      return 'saturate(.9) contrast(1.08) brightness(1.02) hue-rotate(12deg)';

    case 'cinematic':
      return 'saturate(.82) contrast(1.2) brightness(.97)';

    case 'noir':
      return 'grayscale(1) contrast(1.35) brightness(.9)';

    default:
      return 'none';
  }
}

export function CustomizePage({
  photo,
  selected,
  zoom,
  positionX,
  positionY,
  filter,
  onSelect,
  onZoomChange,
  onPositionChange,
  onFilterChange,
  onConfirm,
  onRetake,
}: CustomizePageProps) {
  const previewRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const lastPointer = useRef({ x: 0, y: 0 });

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    dragging.current = true;

    lastPointer.current = {
      x: event.clientX,
      y: event.clientY,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;

    const dx = event.clientX - lastPointer.current.x;
    const dy = event.clientY - lastPointer.current.y;

    lastPointer.current = {
      x: event.clientX,
      y: event.clientY,
    };

    const previewWidth = previewRef.current?.clientWidth ?? 1;
    const previewHeight = previewRef.current?.clientHeight ?? 1;

    const scaleX = 1800 / previewWidth;
    const scaleY = 1200 / previewHeight;

    onPositionChange(
      positionX + dx * scaleX,
      positionY + dy * scaleY,
    );
  };

  const handlePointerUp = () => {
    dragging.current = false;
  };

  const move = (x: number, y: number) => {
    onPositionChange(
      positionX + x,
      positionY + y,
    );
  };

  const imageTransform = `
    translate(
      ${positionX * (previewRef.current?.clientWidth ?? 1800) / 1800}px,
      ${positionY * (previewRef.current?.clientHeight ?? 1200) / 1200}px
    )
    scale(${zoom})
  `;

  return (
    <ScreenShell
      eyebrow="Step 2 of 6"
      heading="Choose your frame"
      subheading={selected.description}
      accent={selected.accent}
      wide
    >
      <div className="customize">

        {/* MAIN PREVIEW */}
        <div
          ref={previewRef}
          className="customize__preview"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <img
            className="customize__photo"
            src={photo}
            alt="Your photo"
            draggable={false}
            style={{
              transform: imageTransform,
              filter: filterCSS(filter),
            }}
          />

          <img
            className="customize__frame"
            src={resolveAssetUrl(selected.src)}
            alt=""
            aria-hidden="true"
            draggable={false}
          />

          <div className="customize__drag-hint">
            DRAG TO POSITION
          </div>
        </div>

        {/* CONTROLS */}
        <div className="photo-tools">

          <div className="photo-tool">
            <div className="photo-tool__header">
              <span>ZOOM</span>
              <strong>{zoom.toFixed(1)}×</strong>
            </div>

            <div className="zoom-controls">
              <button
                type="button"
                onClick={() => onZoomChange(Math.max(1, zoom - 0.1))}
              >
                −
              </button>

              <input
                type="range"
                min="1"
                max="2"
                step="0.1"
                value={zoom}
                onChange={(event) =>
                  onZoomChange(Number(event.target.value))
                }
              />

              <button
                type="button"
                onClick={() => onZoomChange(Math.min(2, zoom + 0.1))}
              >
                +
              </button>
            </div>
          </div>

          <div className="photo-tool">
            <div className="photo-tool__header">
              <span>POSITION</span>

              <button
                type="button"
                className="position-reset"
                onClick={() => onPositionChange(0, 0)}
              >
                RESET
              </button>
            </div>

            <div className="position-controls">
              <button type="button" onClick={() => move(0, -20)}>
                ↑
              </button>

              <div>
                <button type="button" onClick={() => move(-20, 0)}>
                  ←
                </button>

                <button
                  type="button"
                  className="position-center"
                  onClick={() => onPositionChange(0, 0)}
                >
                  ●
                </button>

                <button type="button" onClick={() => move(20, 0)}>
                  →
                </button>
              </div>

              <button type="button" onClick={() => move(0, 20)}>
                ↓
              </button>
            </div>
          </div>

          <div className="photo-tool">
            <div className="photo-tool__header">
              <span>FILTER</span>
            </div>

            <div className="filter-grid">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={
                    filter === item.id
                      ? 'filter-button filter-button--active'
                      : 'filter-button'
                  }
                  onClick={() => onFilterChange(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

        </div>

        {/* BORDER STRIP */}
        <div
          className="customize__frames"
          role="radiogroup"
          aria-label="Photo frames"
        >
          {BORDERS.map((border) => (
            <button
              key={border.id}
              type="button"
              className={
                selected.id === border.id
                  ? 'frame-tile frame-tile--active'
                  : 'frame-tile'
              }
              onClick={() => onSelect(border)}
            >
              <span className="frame-tile__thumb">
                <img
                  className="frame-tile__photo"
                  src={photo}
                  alt=""
                  draggable={false}
                />

                <img
                  className="frame-tile__overlay"
                  src={resolveAssetUrl(border.src)}
                  alt=""
                  draggable={false}
                />
              </span>

              <span className="frame-tile__name">
                {border.name}
              </span>
            </button>
          ))}
        </div>

        {/* BUTTONS */}
        <div className="button-row customize__actions">
          <BoothButton
            variant="ghost"
            onClick={onRetake}
          >
            Retake
          </BoothButton>

          <BoothButton
            onClick={onConfirm}
          
          >
            Use This Frame
          </BoothButton>
        </div>

      </div>
    </ScreenShell>
  );
}