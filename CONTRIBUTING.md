# Contributing

Copy [the profile submission template](docs/device-profile-template.json). Assign a unique manufacturer/model ID. Set the revision for changes, preserve provenance and attach the documentation URL or your measurement notes. Use null for unmeasured features. Add fixtures with invented coordinates only under `tests/`. Add photographs or diagrams only when you have permission to share them.

Include the tools, device variant and measurement uncertainty in your notes. Identify the independent checks you performed. See [DEVICE_PROFILES.md](DEVICE_PROFILES.md) and [MEASUREMENT_GUIDE.md](MEASUREMENT_GUIDE.md).

Keep reusable solids in `cad/` and layout decisions in `core/`. Update the interface version for any incompatible changes. Run the commands in [DEVELOPMENT.md](DEVELOPMENT.md) before submitting a change. The repository is preparing for open source release. Contribution terms and the final licence remain to be decided.
