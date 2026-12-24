import { useEffect, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { Button, IconButton, Modal } from "./UI";
import "./avatarCrop.css";

type Point = { x: number; y: number };
type Frame = Point & { zoom: number };
const center: Frame = { x: 0, y: 0, zoom: 1 };
const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n));

export default function AvatarCrop({ file, onClose, onApply }: {
  file: File; onClose: () => void; onApply: (url: string) => void;
}) {
  const [image, setImage] = useState<ImageBitmap>();
  const [error, setError] = useState("");
  const [frame, setFrame] = useState(center);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, Point>());

  useEffect(() => {
    if (!file.type.startsWith("image/") || file.size > 15 * 1024 * 1024) {
      setError("Choose an image smaller than 15 MB.");
      return;
    }
    let closed = false;
    let bitmap: ImageBitmap | undefined;
    createImageBitmap(file).then(photo => {
      if (closed) return photo.close();
      bitmap = photo;
      setImage(photo);
    }).catch(() => {
      if (!closed) setError("Couldn’t open that picture. Try a JPG, PNG or WebP file.");
    });
    return () => { closed = true; bitmap?.close(); };
  }, [file]);

  // Use fractions of the crop width so resizing the dialog never shifts the photo.
  const short = image ? Math.min(image.width, image.height) : 1;
  const width = image ? image.width / short : 1;
  const height = image ? image.height / short : 1;
  const min = Math.min(.75, 1 / Math.max(width, height));
  function adjust(factor: number, dx = 0, dy = 0) {
    setFrame(old => {
      const zoom = Math.max(min, Math.min(5, old.zoom * factor));
      const ratio = zoom / old.zoom;
      return {
        zoom,
        x: clamp(old.x * ratio + dx, Math.abs(width * zoom - 1) / 2),
        y: clamp(old.y * ratio + dy, Math.abs(height * zoom - 1) / 2),
      };
    });
  }

  function draw(target: HTMLCanvasElement, photo: ImageBitmap) {
    const ctx = target.getContext("2d")!;
    const size = target.width;
    const w = width * frame.zoom, h = height * frame.zoom;
    ctx.fillStyle = "#241d19";
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(photo, size * (.5 + frame.x - w / 2), size * (.5 + frame.y - h / 2), size * w, size * h);
  }
  useEffect(() => {
    if (canvas.current && image) draw(canvas.current, image);
  }, [frame, image]);

  function apply() {
    if (!image) return;
    const output = document.createElement("canvas");
    output.width = output.height = 256;
    draw(output, image);
    onApply(output.toDataURL("image/jpeg", .85));
  }

  return <Modal title="Adjust profile picture" onClose={onClose}>
    {error ? <p role="alert">{error}</p> : !image ? <p role="status">Opening picture…</p> :
      <div className="avatar-crop">
        <canvas ref={canvas} width={640} height={640} tabIndex={0}
          aria-label="Profile picture preview. Drag or use arrow keys to reposition."
          onKeyDown={e => {
            const step = e.shiftKey ? .1 : .02;
            const direction = {ArrowLeft: [-step,0], ArrowRight: [step,0], ArrowUp: [0,-step], ArrowDown: [0,step]}[e.key];
            if (!direction) return;
            e.preventDefault();
            e.stopPropagation();
            adjust(1, direction[0], direction[1]);
          }}
          onPointerDown={e => {
            if (e.button !== 0 || pointers.current.size >= 2) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            pointers.current.set(e.pointerId, {x:e.clientX, y:e.clientY});
          }}
          onPointerMove={e => {
            const old = pointers.current.get(e.pointerId);
            if (!old) return;
            const other = [...pointers.current.values()].find(p => p !== old);
            const size = e.currentTarget.getBoundingClientRect().width;
            const dx = (e.clientX - old.x) / size, dy = (e.clientY - old.y) / size;
            if (other) {
              const before = Math.hypot(old.x - other.x, old.y - other.y);
              const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
              if (before && after) adjust(after / before, dx / 2, dy / 2);
            } else adjust(1, dx, dy);
            pointers.current.set(e.pointerId, {x:e.clientX, y:e.clientY});
          }}
          onLostPointerCapture={e => pointers.current.delete(e.pointerId)}
        />
        <p>Drag to position your photo</p>
        <div className="avatar-zoom">
          <IconButton label="Zoom out" disabled={frame.zoom <= min} onClick={() => adjust(1 / 1.2)}><Minus /></IconButton>
          <input type="range" aria-label="Zoom" min={min} max={5} step="any" value={frame.zoom}
            aria-valuetext={Math.round(frame.zoom * 100) + "%"}
            onChange={e => adjust(e.target.valueAsNumber / frame.zoom)} />
          <IconButton label="Zoom in" disabled={frame.zoom >= 5} onClick={() => adjust(1.2)}><Plus /></IconButton>
        </div>
        <div className="avatar-crop-actions">
          <IconButton label="Reset crop" onClick={() => setFrame(center)}><RotateCcw size={18} /></IconButton>
          <Button type="button" className="secondary" onClick={onClose}>Cancel</Button>
          <Button type="button" onClick={apply}>Apply</Button>
        </div>
      </div>}
  </Modal>;
}
