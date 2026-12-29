# -*- coding: utf-8 -*-
"""大阪市中央卸売市場(本場・東部)のゆず日別取扱データを取得する。

データ源: https://www.shijou.city.osaka.jp/sikyo/nippou/hinmoku.html
CSVのURLは規則的:
  /data/webroot/nippou/hinmoku/YYYYMM/YYYYMMDD-{ichiba}1-1-39300000.csv
  ichiba: 1=本場, 2=東部  /  39300000 = ゆず(品目コード13930)

値段は「単位」の列の重さ(0.05kg〜10kg。産地と日で違う)あたりの円なので、
原本のままの値と単位(unit_kg)に加えて、1kgあたりに直した値(*_per_kg)も保存する。
"""
import csv
import io
import sys
from datetime import date, timedelta

from common import DATA_DIR, http_get, jst_today, load_json, save_json, to_num

BASE = "https://www.shijou.city.osaka.jp/data/webroot/nippou/hinmoku"
MARKETS = {"1": "honjo", "2": "tobu"}
OUT = DATA_DIR / "osaka_daily.json"

# 何日前まで遡って取得するか(過去分は市場サイト側で順次消える可能性があるため
# 一度取れた分はJSONに残し続ける)
BACKFILL_DAYS = 60

# 取得済みでも、直近のこの日数は毎回取り直す。日報CSVは次の営業日の朝まで書き足されるため
# (2026年5〜12月で最も遅い書き足しは4日後。年末年始の長い休みのぶんも見込む)
RECHECK_DAYS = 10


def per_kg(price, unit_kg):
    """単位あたりの値段を1kgあたりにする。単位か値段が読めなければ、数字を作らず None。"""
    return round(price / unit_kg) if price is not None and unit_kg else None


def make_origin(name, qty, unit_kg, seri, aitai, avg):
    """1産地ぶんの記録。seri・aitai・avg は原本のまま、*_per_kg は1kgあたりの円。"""
    return {
        "name": name,
        "qty": qty,
        "unit_kg": unit_kg,
        "seri": seri,
        "aitai": aitai,
        "avg": avg,
        "seri_per_kg": {k: per_kg(v, unit_kg) for k, v in seri.items()},
        "aitai_per_kg": {k: per_kg(v, unit_kg) for k, v in aitai.items()},
        "avg_per_kg": per_kg(avg, unit_kg),
    }


def lacks_unit(rec):
    """単位を保存していなかったころ(2026-12-29まで)の記録か。"""
    return any("unit_kg" not in o for o in rec["origins"])


def parse_daily_csv(text):
    """日報CSVから {total_kg, origins:[make_origin の形]} を返す。"""
    rows = list(csv.reader(io.StringIO(text)))
    origins = []
    total = None
    in_table = False
    for r in rows:
        if not r or not r[0].strip():
            continue
        c0 = r[0].strip()
        if c0.startswith("（総取扱量"):
            total = to_num(c0.split("kg")[0].replace("（総取扱量", ""))
            continue
        if c0.startswith("産"):
            in_table = True
            continue
        if in_table:
            if c0.startswith(("※", "◇", "【", "★")):
                break
            vals = [to_num(x) for x in r[1:]]
            if len(r) >= 11 and to_num(r[1]) is not None:
                origins.append(make_origin(
                    name=c0,
                    qty=to_num(r[1]),
                    unit_kg=to_num(r[2]) if r[3].strip() == "kg" else None,
                    seri={"high": to_num(r[4]), "mid": to_num(r[5]), "low": to_num(r[6])},
                    aitai={"high": to_num(r[7]), "mid": to_num(r[8]), "low": to_num(r[9])},
                    avg=to_num(r[10]),
                ))
    if not origins:
        return None
    return {"total_kg": total, "origins": origins}


def main():
    data = load_json(OUT)
    today = jst_today()
    days = {today - timedelta(days=n) for n in range(BACKFILL_DAYS + 1)}
    # 単位の無い記録は、何日前のものでも原本を取り直す
    days |= {date.fromisoformat(key) for key, markets in data.items()
             if any(lacks_unit(rec) for rec in markets.values())}
    added = 0
    for d in sorted(days, reverse=True):
        key = d.strftime("%Y-%m-%d")
        for icode, mname in MARKETS.items():
            rec = data.get(key, {}).get(mname)
            if rec and not lacks_unit(rec) and (today - d).days > RECHECK_DAYS:
                continue  # 取得済みで、もう書き足されない日
            url = f"{BASE}/{d:%Y%m}/{d:%Y%m%d}-{icode}1-1-39300000.csv"
            b = http_get(url)
            if b is None:
                if rec and lacks_unit(rec):  # 原本がもう無い: 元の値だけ残し、1kgあたりは「なし」にする
                    rec["origins"] = [
                        make_origin(o["name"], o["qty"], None, o["seri"], o["aitai"], o["avg"])
                        for o in rec["origins"]]
                continue  # データなし(休市・入荷なし)
            parsed = parse_daily_csv(b.decode("cp932", errors="replace"))
            if parsed and parsed != rec:
                data.setdefault(key, {})[mname] = parsed
                added += 1
                print(f"  {key} {mname}: {parsed['total_kg']}kg")
    save_json(OUT, data)
    print(f"大阪日次: {added}件 追加・更新 (合計 {len(data)}日分)")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
