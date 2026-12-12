#!/bin/sh
# Empaqueta la extensión como .xpi (zip) para instalarla desde "Instalar complemento desde archivo".
cd "$(dirname "$0")" && rm -f ansiviewer.xpi && zip -r -q ansiviewer.xpi manifest.json background.js content.js lib viewer icons && echo "ansiviewer.xpi listo"
