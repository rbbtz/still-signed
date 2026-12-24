"""Builds the four sample pictures: one signed master and three copies that lose something on the way.

Needs: pip install c2pa-python pillow, plus the public C2PA test certificate (es256.pub, es256.pem).
Run: python3 scripts/make_sample.py picture.jpg certificate_folder
"""
import base64, io, json, struct, sys
from pathlib import Path
import c2pa
from PIL import Image, ImageEnhance

OUT = Path(__file__).resolve().parent.parent / "data"
SOURCE = "http://cv.iptc.org/newscodes/digitalsourcetype/digitalCapture"
XMP = f"""<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" photoshop:Credit="Purchase, The Annenberg Foundation Gift, 1993" Iptc4xmpExt:DigitalSourceType="{SOURCE}"><dc:creator><rdf:Seq><rdf:li>The Metropolitan Museum of Art</rdf:li></rdf:Seq></dc:creator><dc:rights><rdf:Alt><rdf:li xml:lang="x-default">Public domain, CC0</rdf:li></rdf:Alt></dc:rights></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>""".encode()

def segments(data):
    """Every header segment of a JPEG, and the index where the picture data starts."""
    out, i = [], 2
    while data[i + 1] != 0xDA:
        n = struct.unpack(">H", data[i + 2:i + 4])[0]
        out.append((data[i + 1], data[i:i + 2 + n]))
        i += 2 + n
    return out, i

def main(picture, certs):
    certs = Path(certs)
    image = Image.open(picture).convert("RGB")
    image.thumbnail((900, 900))
    plain = io.BytesIO()
    image.save(plain, "JPEG", quality=84, xmp=XMP)
    plain.seek(0)
    signer = c2pa.Signer.from_info(c2pa.C2paSignerInfo(alg=b"es256", sign_cert=(certs / "es256.pub").read_bytes(), private_key=(certs / "es256.pem").read_bytes(), ta_url=None))
    manifest = {"claim_generator_info": [{"name": "Still Signed sample", "version": "1.0"}], "format": "image/jpeg", "title": "Wheat Field with Cypresses",
                "assertions": [{"label": "c2pa.actions", "data": {"actions": [{"action": "c2pa.created", "digitalSourceType": SOURCE}]}}]}
    signed = io.BytesIO()
    c2pa.Builder(manifest).sign(signer, "image/jpeg", plain, signed)
    master = signed.getvalue()
    (OUT / "1-master.jpg").write_bytes(master)

    # An agency brightens the picture and copies the old records across, so the signature no longer fits.
    edited = io.BytesIO()
    ImageEnhance.Color(ImageEnhance.Brightness(image).enhance(1.12)).enhance(1.25).save(edited, "JPEG", quality=84)
    edited = edited.getvalue()
    keep = b"".join(s for m, s in segments(master)[0] if m in (0xE1, 0xEB))
    (OUT / "2-color-corrected.jpg").write_bytes(edited[:2] + keep + edited[2:])

    # A website rebuilds the file at a smaller size and keeps only the rights fields.
    small = Image.open(io.BytesIO((OUT / "2-color-corrected.jpg").read_bytes()))
    small.thumbnail((640, 640))
    small.save(OUT / "3-website.jpg", "JPEG", quality=78, xmp=XMP)

    # An image service converts it for the browser and drops everything.
    tiny = small.copy(); tiny.thumbnail((480, 480)); tiny.info.clear()
    tiny.save(OUT / "4-image-service.webp", "WEBP", quality=74)

    # The page opens straight from disk, where a browser will not fetch files, so the bytes travel in a script.
    names = ["1-master.jpg", "2-color-corrected.jpg", "3-website.jpg", "4-image-service.webp"]
    packed = [{"name": n, "data": base64.b64encode((OUT / n).read_bytes()).decode()} for n in names]
    (OUT / "sample.js").write_text("window.SAMPLE=" + json.dumps(packed) + ";\n")

if __name__ == "__main__":
    main(*sys.argv[1:3])
