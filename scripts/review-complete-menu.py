"""Read-only PDF inspection. Writes only separate generated derivatives."""
import hashlib
import json
import subprocess
from pathlib import Path
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(r"C:\Users\nico\Downloads\grab menu all images\earvins menu (1).pdf")
OUT = ROOT / "generated-assets" / "menu-review" / "complete-menu"

def main():
    original = SOURCE.read_bytes()
    fingerprint = hashlib.sha256(original).hexdigest()
    reader = PdfReader(SOURCE)
    if len(reader.pages) != 15:
        raise ValueError("Expected the user's 15-page menu")
    OUT.mkdir(parents=True, exist_ok=True)
    inventory = []
    for number, page in enumerate(reader.pages, 1):
        images = []
        for index, image in enumerate(page.images):
            image_name = f"page-{number:02d}-embedded-{index:02d}{Path(image.name).suffix}"
            target = OUT / image_name
            target.write_bytes(image.data)
            images.append({"file": str(target), "bytes": len(image.data), "sha256": hashlib.sha256(image.data).hexdigest()})
        inventory.append({"page": number, "text": page.extract_text(), "images": images, "width": float(page.mediabox.width), "height": float(page.mediabox.height)})
    subprocess.run(["pdftoppm", "-scale-to", "1800", "-png", str(SOURCE), str(OUT / "page")], check=True, capture_output=True)
    if hashlib.sha256(SOURCE.read_bytes()).hexdigest() != fingerprint:
        raise ValueError("Original PDF changed")
    (OUT / "pdf-inventory.json").write_text(json.dumps({"source": str(SOURCE), "sha256": fingerprint, "pages": inventory}, indent=2), encoding="utf-8")
    print(json.dumps({"pages": len(inventory), "embeddedImages": sum(len(p["images"]) for p in inventory), "textCharacters": sum(len(p["text"]) for p in inventory), "originalUnchanged": True}))

if __name__ == "__main__":
    main()
