# The mathematics

This explains how Heliovyn gets from a date and a floor plan to minutes of sunlight. Each part names the code
that does it.

## 1. Where the sun is

[`src/solar/position.ts`](../src/solar/position.ts) uses the low-precision solar equations from Jean Meeus,
_Astronomical Algorithms_ (2nd ed., chapters 12, 22 and 25). They are also the basis of the
[NOAA Solar Calculator](https://gml.noaa.gov/grad/solcalc/).

1. **Time.** Universal time becomes a Julian date, then $T$, the number of Julian centuries since the year 2000.
2. **Orbit.** The mean longitude $L_0$ and mean anomaly $M$ are polynomials in $T$. The equation of centre $C$,
   a short sine series in $M$, corrects for the elliptical orbit. The apparent longitude $\lambda$ is $L_0 + C$
   with small corrections for nutation and aberration.
3. **Equator.** With the tilt of the Earth's axis $\varepsilon$, the declination is
   $\delta = \arcsin(\sin(\varepsilon) \sin(\lambda))$ and the right ascension is
   $\alpha = \text{atan2}(\cos(\varepsilon) \sin(\lambda), \cos(\lambda))$.
4. **Observer.** The hour angle $H$ is the local sidereal time minus $\alpha$. At latitude $\varphi$, the
   elevation $e$ and the azimuth $A$, measured clockwise from north, are

```math
\sin(e) = \sin(\varphi) \sin(\delta) + \cos(\varphi) \cos(\delta) \cos(H)
```

```math
A = 180^\circ + \text{atan2}(\sin(H), \cos(H) \sin(\varphi) - \tan(\delta) \cos(\varphi))
```

5. **Air.** Refraction lifts the sun by about half a degree at the horizon and almost nothing higher up. It is
   added with Sæmundsson's formula for average pressure and temperature.

**Accuracy.** The tests compare 1,200 positions with the NREL Solar Position Algorithm, as implemented by
[pvlib](https://pvlib-python.readthedocs.io/). They cover ten places on both hemispheres and five years from 2000
to 2099. The largest difference in either angle is below 0.01°. The sun itself is about 0.5° wide.

## 2. Which moment is meant

[`src/solar/time.ts`](../src/solar/time.ts) converts clock time to universal time with the time zone data built
into the browser. A day runs from one local midnight to the next, so it lasts 23 or 25 hours when the clocks
change. The simulation steps through real minutes and only uses clock time for labels and for your chosen hours.

Sunrise and sunset are found by scanning the day for moments when the sun's centre crosses −0.833°, then
narrowing each one down by bisection. Scanning also gives the right answer near the poles, where there may be no
crossing at all.

## 3. From the sky to the room

The room has its own axes: $x$ to the right on the plan, $y$ down the plan and $z$ up from the floor. If the top
wall faces compass direction $\beta$, the unit vector towards the sun is

```math
\mathbf{d} = \big(\cos(e) \sin(A-\beta), -\cos(e) \cos(A-\beta), \sin(e)\big)
```

This is the only place where the room's orientation enters. Everything after it happens in room coordinates
([`src/geometry/coords.ts`](../src/geometry/coords.ts)).

## 4. Does light reach a point?

Light travels in straight lines, so the question can be asked backwards. A point $\mathbf{p}$ is in direct sun
when the ray $\mathbf{p} + t \mathbf{d}$ leaves the room through a window. For each window
([`src/geometry/rays.ts`](../src/geometry/rays.ts)):

1. If $\mathbf{d}\cdot\mathbf{n} \le 0$ for the wall's outward normal $\mathbf{n}$, the sun is behind that wall.
2. If the sun is lower than the window's skyline angle, something outside hides it.
3. Otherwise, find where the ray meets the inner face of the wall and check that it is inside the opening. Do the
   same at the outer face. Passing both is what makes thick walls shade their own windows.

The room is a rectangle, which is convex, so a ray cannot cross another wall first.

### Doing it quickly

All points in one simulation have the same height $h$, and all rays at one moment are parallel. That makes it
possible to solve the test once per window and moment. Let $n$ be a point's distance from the wall and $u$ its
position along it. With $s$ and $r$ the sideways and upward movement of the ray per metre travelled towards the
wall, the point is lit exactly when

```math
\frac{z_\text{bottom}-h}{r} \le n \le \frac{z_\text{top}-h}{r} \quad\text{and}\quad
u_\text{low} \le u + s n \le u_\text{high}
```

The limits already include the part hidden by the thickness of the wall. This is a parallelogram on the plan, and
the same shape is drawn as the patch of light. A test compares this shortcut with the full three-dimensional ray
test in 60,000 random cases, and they always agree.

## 5. Adding up a day

[`src/simulation/exposure.ts`](../src/simulation/exposure.ts) covers the room with cells and splits the day into
equal steps. The sun is sampled in the middle of each step, and only while it is up. The exposure of a cell is
the total length of the steps in which its centre is lit by at least one window:

```math
E(\mathbf{p}) = \sum_i \Delta t \cdot \mathbb{1}\big[\mathbf{p} \text{ is lit at } t_i\big]
```

| Detail   | Distance between points | Step       |
| -------- | ----------------------- | ---------- |
| Quick    | 20 cm                   | 10 minutes |
| Standard | 10 cm                   | 5 minutes  |
| Fine     | 5 cm                    | 2 minutes  |

The error at one point is about one step each time light arrives or leaves. The work grows with points × steps ×
windows that face the sun.

The detailed reading for the checked spot uses one-minute steps and does not depend on the grid.

## 6. Light in 3D

For the 3D view, the corners of the opening are projected along the light onto the floor and each wall, and the
results are clipped to those surfaces ([`src/geometry/surfaces.ts`](../src/geometry/surfaces.ts)). A test checks
that light is conserved: seen from the sun, the patches add up to exactly the area of the opening.

## What this leaves out

The sun is treated as a point, so shadows have hard edges. Clouds, reflected and scattered light, glass, frames,
curtains and furniture shadows are not modelled. The results are hours of possible direct sun, not brightness.

$$
$$
