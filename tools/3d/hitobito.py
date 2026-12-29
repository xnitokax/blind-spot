# 1億2千万人の群れに並べる、一人ずつちがう人を作る（2026/12/29 nitoka「人に個性持たせるのむずいかな？」）
#   使い方：python3 -I tools/3d/hitobito.py <ara3d-data の assets> <mpfb2 の src/mpfb/data> <書き出し先のフォルダ>
#     → 00.glb 〜 と、list.json（髪・服の絵の名前と、しぐさ）。このあと node hitobito.mjs で一枚の絵（docs/3d/hitobito.webp）に焼く
#   体・服・髪は hito.py と同じ CC0 のデータ。色は人の区別に使わない（みんな同じ光で描く）。ちがうのは、年・体つき・背丈・髪・服・しぐさ
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

A, MP, OUT = sys.argv[1:4]
HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)
M = "macrodetails/"
RACE = ("asian", "asian", "asian", "asian", "caucasian", "asian", "asian", "asian", "asian", "african")


def shape(sex, age, w, h, seed):
    """age：0 子ども・0.5 若い・1 お年寄り　w：-1 やせ 〜 1 ふくよか　h：-1 低い 〜 1 高い"""
    h *= 0.45  # 背のちがいは、ほどほどに（そのままだと、頭が絵からはみ出す）
    d = {}
    ages = [("child", max(0, 1 - age * 2)), ("young", 1 - abs(age * 2 - 1)), ("old", max(0, age * 2 - 1))]
    for a, k in ages:
        if k < 0.01:
            continue
        d[f"{M}{RACE[seed % 10]}-{sex}-{a}"] = k
        t = "minweight" if w < 0 else "maxweight"
        d[f"{M}universal-{sex}-{a}-averagemuscle-averageweight"] = k * (1 - abs(w))
        d[f"{M}universal-{sex}-{a}-averagemuscle-{t}"] = k * abs(w)
        if h:
            d[f"{M}height/{sex}-{a}-averagemuscle-averageweight-{'max' if h > 0 else 'min'}height"] = k * abs(h)
    r = lambda n: ((seed * 7919 + n * 104729) % 1000) / 1000  # いつも同じ、ばらばらの数
    pick = lambda n, a, b: d.update({(a if r(n) < 0.5 else b): abs(r(n) - 0.5) * 1.5})
    pick(1, "head/head-oval", "head/head-round")
    pick(2, "nose/nose-scale-horiz-decr", "nose/nose-scale-horiz-incr")
    pick(3, "chin/chin-width-decr", "chin/chin-width-incr")
    pick(4, "neck/neck-scale-horiz-decr", "neck/neck-scale-horiz-incr")
    if age > 0.8:
        d["head/head-age-incr"] = 0.6
    return d


# 性別・年・太さ・背・服・髪・ほか（glass めがね／hat 帽子）・しぐさ（hitobito.mjs の POSE）
F, B = "female", "male"
fel = "outfit_female_elegantsuit01"
tfs, tfd = "outfit_toigo_female_suit", "outfit_toigo_female_double-breasted_suit"
m = lambda n: f"outfit_male_casualsuit0{n}"
mel, wor, mdb, mdj, bow = "outfit_male_elegantsuit01", "outfit_male_worksuit01", "outfit_toigo_male_double-breasted_suit", "outfit_toigo_suit_with_dinner_jacket", "outfit_toigo_suit_with_jacket_and_bowtie"
kim = "outfit_mindfront_kimono"
PEOPLE = [
    (B, 0.55, 0.1, 0.2, mel, "hair_short02", {}, "phone"),
    (F, 0.5, -0.4, 0, tfs, "hair_ponytail01", {}, "arms"),
    (B, 0.95, 0.1, -0.5, m(5), "hair_short04", {"hat": "hat_fedora01"}, "back"),
    (F, 0.08, 0, 0, wor, "hair_elvs_double_mh_braid", {}, "down"),
    (B, 0.5, 0.75, 0, m(1), "hair_short03", {"glass": 1}, "hip"),
    (F, 0.95, 0.2, -0.6, kim, "hair_rehmanpolanski_hair_bun_brown", {}, "clasp"),
    (B, 0.42, -0.5, 0.5, m(1), "hair_afro01", {}, "pocket"),
    (F, 0.55, 0.3, -0.2, fel, "hair_bob01", {"glass": 1}, "book"),
    (B, 0.6, 0.2, 0.1, wor, "hair_short01", {}, "arms"),
    (F, 0.45, -0.5, 0.4, m(3), "hair_elvs_french_braid_variation", {}, "stretch"),
    (B, 0.1, -0.1, 0, m(3), "hair_short02", {}, "wave"),
    (F, 0.7, 0.6, -0.3, tfd, "hair_culturalibre_hair_01", {}, "hip"),
    (B, 0.75, 0.35, 0.3, mdb, "hair_short04", {"glass": 1}, "tie"),
    (F, 0.48, 0, 0, tfd, "hair_long01", {}, "phone"),
    (B, 0.5, 0, -0.3, m(5), "hair_culturalibre_hair_02", {}, "ear"),
    (F, 0.52, -0.2, 0.1, fel, "hair_toigo_inverted_bob", {}, "clasp"),
    (B, 0.98, -0.6, -0.4, m(3), "hair_short01", {"glass": 1}, "back"),
    (F, 0.25, -0.3, 0, tfs, "hair_toigo_blunt_bob_with_bangs", {}, "phone"),
    (B, 0.48, 0.45, 0.4, mdj, "hair_short03", {}, "pocket"),
    (F, 0.85, 0.4, -0.4, m(5), "hair_toigo_curled_under_bob", {"glass": 1}, "arms"),
    (B, 0.58, -0.3, 0.2, mel, "hair_culturalibre_hair_05", {}, "ear"),
    (F, 0.5, 0.15, 0.2, tfs, "hair_elvs_reverse_french_braid_bun", {}, "book"),
    (B, 0.3, -0.4, 0, m(1), "hair_short04", {}, "pocket"),
    (F, 0.62, -0.1, 0, tfd, "hair_toigo_blunt_bob", {}, "tie"),
    (B, 0.52, 0.1, 0, bow, "hair_short02", {"hat": "hat_fedora_cocked"}, "clasp"),
    (F, 0.4, 0.5, -0.4, m(3), "hair_braid01", {}, "wave"),
    (B, 0.8, 0.8, -0.1, m(5), "hair_short01", {}, "hip"),
    (F, 0.56, -0.6, 0.3, fel, "hair_bob02", {}, "ear"),
    (B, 0.5, 0.2, 0.6, wor, "hair_short03", {"glass": 1}, "down"),
    (F, 0.05, 0.1, 0, m(3), "hair_toigo_inverted_bob_with_bangs", {}, "clasp"),
    (B, 0.65, -0.2, -0.2, mdb, "hair_short02", {}, "back"),
    (F, 0.9, -0.5, -0.5, kim, "hair_short01", {}, "phone"),
]


def make(i):
    sex, age, w, h, suit, hair, x, pose = PEOPLE[i]
    d = shape(sex, age, w, h, i * 3 + 1)
    d["parts"] = {"suit": suit, "hair": hair, "brow": f"eyebrows_eyebrow{i % 12 + 1:03d}", "lash": "eyelashes_eyelashes03" if sex == B else "eyelashes_eyelashes01", **({"glass": "めがね"} if x.get("glass") else {}), **({"hat": x["hat"]} if x.get("hat") else {})}
    r = subprocess.run([sys.executable, "-I", f"{HERE}/hito.py", "hitobito", A, MP, f"{HERE}/../../docs/3d/mannequin.glb", f"{OUT}/{i:02d}.glb", json.dumps(d)], capture_output=True, text=True)
    if r.returncode:
        print(i, r.stderr[-400:])
    return {"suit": suit, "hair": hair, "hat": x.get("hat"), "pose": pose, "old": age, "sex": sex}


with ThreadPoolExecutor(4) as e:
    out = list(e.map(make, range(len(PEOPLE))))
json.dump(out, open(f"{OUT}/list.json", "w"), indent=1)
print(len(out), "人")
