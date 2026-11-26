import os
import zipfile
import json
import shutil

src_dir = r"D:\riihimaki-apps\logos"
target_dir = r"D:\riihimaki-apps\logos\standardized"
os.makedirs(target_dir, exist_ok=True)

manifest = {
    "version": "1.0.0",
    "format": "valopankki-package",
    "parishSlug": "riihimaki",
    "parishName": "Riihimäen seurakunta",
    "exportedAt": "2026-11-26T23:45:00Z",
    "bundleTitle": "Riihimäen seurakunnan viralliset logot",
    "description": "Keskuskirkon siluetti-vaakalogot ja kirkon virallinen ympyrälogo vektori- ja rasteriformaateissa.",
    "assets": [
        {
            "file": "riihimaen-seurakunta-vaakalogo-vari.svg",
            "title": "Riihimäen seurakunta — Vaakalogo (Burgundi / Läpinäkyvä)",
            "description": "Virallinen seurakunnan kirkko-vaakalogo burgundinpunaisena (#7D003F) läpinäkyvällä taustalla. Ensisijainen vaakatunnus.",
            "format": "svg",
            "kind": "logo",
            "isBrandAsset": True,
            "isPersonal": False,
            "tags": ["logo", "riihimaki", "vaakalogo", "burgundi", "vektori", "virallinen"],
            "dominantColors": ["#7D003F"],
            "aspectRatio": "2.8:1",
            "sourceOriginal": "Vaakalogo - väri - vektorigrafiikka (1).svg"
        },
        {
            "file": "riihimaen-seurakunta-vaakalogo-vari-valkoinen-tausta.svg",
            "title": "Riihimäen seurakunta — Vaakalogo (Burgundi / Valkoinen tausta)",
            "description": "Virallinen kirkko-vaakalogo burgundinpunaisena valkoisella suorakaidetaustalla painotuotteisiin ja dokumentteihin.",
            "format": "svg",
            "kind": "logo",
            "isBrandAsset": True,
            "isPersonal": False,
            "tags": ["logo", "riihimaki", "vaakalogo", "burgundi", "valkoinen-tausta", "vektori"],
            "dominantColors": ["#7D003F", "#FFFFFF"],
            "aspectRatio": "2.8:1",
            "sourceOriginal": "Vaakalogo - väri, tausta - vektori (1).svg"
        },
        {
            "file": "riihimaen-seurakunta-vaakalogo-vari-raster.png",
            "title": "Riihimäen seurakunta — Vaakalogo (Burgundi PNG)",
            "description": "Seurakunnan vaakalogon värillinen PNG-versio läpinäkyvällä taustalla toimistosovelluksiin.",
            "format": "png",
            "kind": "logo",
            "isBrandAsset": True,
            "isPersonal": False,
            "tags": ["logo", "riihimaki", "vaakalogo", "png", "toimisto"],
            "dominantColors": ["#7D003F"],
            "width": 368,
            "height": 137,
            "aspectRatio": "2.68:1",
            "sourceOriginal": "Vaakalogo (väri).png"
        },
        {
            "file": "riihimaen-seurakunta-vaakalogo-kaksirivinen-valkoinen.png",
            "title": "Riihimäen seurakunta — Kaksirivinen logo (Valkoinen / Nega PNG)",
            "description": "Korkearesoluutioinen (1145x424) valkoinen kaksirivinen nimilogo tummille taustoille ja valokuvien päälle.",
            "format": "png",
            "kind": "logo",
            "isBrandAsset": True,
            "isPersonal": False,
            "tags": ["logo", "riihimaki", "kaksirivinen", "valkoinen", "nega", "png", "some"],
            "dominantColors": ["#FFFFFF"],
            "width": 1145,
            "height": 424,
            "aspectRatio": "2.7:1",
            "sourceOriginal": "RiihimäEn Seurakunta - KaksirivinenValkoinen RGB.png"
        },
        {
            "file": "kirkko-ympyralogo-vihrea-rgb.png",
            "title": "Suomen ev.lut. kirkko — Ympyrälogo (Vihreä / Valkoinen)",
            "description": "Suomen evankelis-luterilaisen kirkon virallinen yhteinen ympyrälogo korkealla resoluutiolla (1658x1658 px).",
            "format": "png",
            "kind": "logo",
            "isBrandAsset": True,
            "isPersonal": False,
            "tags": ["logo", "kirkko", "ympyralogo", "evl", "vihrea", "korkearesoluutio"],
            "dominantColors": ["#028342", "#FFFFFF"],
            "width": 1658,
            "height": 1658,
            "aspectRatio": "1:1",
            "sourceOriginal": "Ympyrälogo (4).png"
        }
    ]
}

for item in manifest["assets"]:
    src = os.path.join(src_dir, item["sourceOriginal"])
    dst = os.path.join(target_dir, item["file"])
    shutil.copy2(src, dst)
    print(f"Copied: {item['sourceOriginal']} -> {item['file']}")

manifest_path = os.path.join(target_dir, "manifest.json")
with open(manifest_path, "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2, ensure_ascii=False)

valo_path = r"D:\riihimaki-apps\logos\riihimaen-seurakunta-logot.valo"
with zipfile.ZipFile(valo_path, "w", zipfile.ZIP_DEFLATED) as z:
    z.write(manifest_path, "manifest.json")
    for item in manifest["assets"]:
        z.write(os.path.join(target_dir, item["file"]), item["file"])

print(f"\nBundle created: {valo_path} ({os.path.getsize(valo_path)} bytes)")
