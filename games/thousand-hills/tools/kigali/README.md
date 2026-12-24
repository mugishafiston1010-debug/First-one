# Kigali map

These scripts turn open map data into `assets/kigali/`. Run them in an empty working folder, in this order. They need `numpy scipy numba pillow pyarrow shapely tifffile imagecodecs`.

1. `fetch_overture.py` for `transportation/segment`, `buildings/building`, `base/land`, `base/land_use`, `base/water` (Overture Maps release 2026-12-16.0)
2. Copernicus DEM GLO-30 tiles from the public bucket `copernicus-dem-30m`: `dem.tif` (S02 E030), `dem_S02_00_E029_00.tif`, `dem_S03_00_E029_00.tif`, `dem_S03_00_E030_00.tif`
3. Google Open Buildings 2.5D Temporal, 2023, from the public bucket `open-buildings-temporal-data/v1/geotiffs/19dcc_2023_06_30/`: save `tile_C85_VVcqEDs.tif` and `tile_4OAu2L7oDBs.tif` with the prefix `ob_`
4. `heights.py h`, `route.py`, `terrain.py`, `city.py`, `skyline.py`

`OUT=<folder>` writes the result somewhere else, to compare it with the current files.
