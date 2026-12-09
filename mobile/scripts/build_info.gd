class_name BuildInfo
## Which build this is. CI rewrites BUILD with the run number and commit before exporting.

const VERSION := "0.12"
const BUILD := "dev"


static func text() -> String:
	return "v%s  ·  build %s" % [VERSION, BUILD]
