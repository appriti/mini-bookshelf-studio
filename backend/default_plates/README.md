# Bundled Pre-Sliced Plates

Drop any Bambu Studio `.gcode.3mf` plate exports here (for A1 Mini or P1S) before building the Docker image.
On container startup / plate listing, any `.3mf` file in this directory that is not already present in `/app/data/plates/`
is automatically copied into the live Plate Library with its metadata parsed automatically—so mobile users can tap **Print** immediately.
