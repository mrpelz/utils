BASE_FILE := $(shell npm ls --parseable --silent --workspaces=false "@mrpelz/boilerplate-common" 2>/dev/null)

include $(BASE_FILE)/Makefile

PACKAGE_LOCK_LINT_ARGS := $(PACKAGE_LOCK_LINT_ARGS) git.i.wurstsalat.cloud

# run build before typechecking in order to build inter-dependencies
check_typescript:
	$(MAKE) -s transform_build --ignore-errors

	$(SUB_RUN)

	tsc

# the same for tests, as packages import the build of other ones
check_test:
	$(MAKE) -s transform_build --ignore-errors

	$(SUB_RUN)

	$(JEST) .
