#!/bin/bash
cd "$(dirname "$0")" || exit 1
node plugins/dragon-observer/lib/launch.cjs --panel
