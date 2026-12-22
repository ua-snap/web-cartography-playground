#!/bin/sh
# Runs the prototype GeoServer on http://127.0.0.1:8085/geoserver: npm run geoserver
cd "$(dirname "$0")/../.geoserver/app" || exit 1
JAVA=/opt/homebrew/opt/openjdk@21/bin/java
[ -x "$JAVA" ] || JAVA=java
exec "$JAVA" -Xmx4g -DGEOSERVER_DATA_DIR="$PWD/data_dir" -jar start.jar \
  jetty.http.host=127.0.0.1 jetty.http.port=8085
