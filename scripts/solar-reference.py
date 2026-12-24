# Reference sun positions from pvlib's implementation of the NREL Solar Position Algorithm.
import json, sys, pvlib, pandas as pd, numpy as np
sites=[("Boston",42.36,-71.06),("London",51.51,-0.13),("Singapore",1.35,103.82),("Sydney",-33.87,151.21),("Tromso",69.65,18.96),("Quito",-0.18,-78.47),("Cape Town",-33.92,18.42),("Anchorage",61.22,-149.9),("McMurdo",-77.85,166.67),("Tokyo",35.68,139.69)]
rng=np.random.default_rng(20261224)
rows=[]
for n,la,lo in sites:
    for y in (2000,2024,2026,2050,2099):
        t=pd.DatetimeIndex(sorted(pd.Timestamp(f"{y}-01-01",tz="UTC")+pd.Timedelta(minutes=int(m)) for m in rng.integers(0,365*1440,24)))
        r=pvlib.solarposition.spa_python(t,la,lo,altitude=0,pressure=101000,temperature=10,delta_t=69,how="numpy")
        for ts,x in zip(t,r.itertuples()):
            rows.append([int(ts.timestamp()),la,lo,round(x.azimuth,5),round(x.elevation,5),round(x.apparent_elevation,5)])
json.dump({"source":f"pvlib {pvlib.__version__} spa_python (NREL SPA, Reda and Andreas 2004), 101000 Pa, 10 C, delta_t 69 s, altitude 0 m","columns":["unixSeconds","latitude","longitude","azimuth","elevation","apparentElevation"],"rows":rows},open(sys.argv[1],"w"),separators=(",",":"))
print(len(rows))
