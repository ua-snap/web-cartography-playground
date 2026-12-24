<?xml version="1.0" encoding="UTF-8"?>
<StyledLayerDescriptor version="1.0.0" xmlns="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc">
  <NamedLayer>
    <Name>water</Name>
    <UserStyle>
      <!-- Solid sea, with the climate data showing through lakes and rivers. Leaves out lakes
           smaller than 1 km². The GeoPackage has lakes down to 0.25 km². Change the size in both
           rules.

           Shorelines, lakes and rivers are drawn solid, then blended in one go at 50%
           ("composite-base" starts a group, which lasts until the next one). Making the fills
           themselves transparent would show the shorelines under them and darken places where
           rivers and lakes overlap.

           Gray, because blues mean cool temperatures on these maps. Not a multiply blend, because
           that turns a color into something very close to the next class of the climate data's
           palettes. -->
      <!-- Shorelines, under all the water so that none show where rivers meet lakes or the sea. -->
      <FeatureTypeStyle>
        <Rule>
          <ogc:Filter>
            <ogc:Or>
              <ogc:PropertyIsNotEqualTo><ogc:PropertyName>kind</ogc:PropertyName><ogc:Literal>lake</ogc:Literal></ogc:PropertyIsNotEqualTo>
              <ogc:PropertyIsGreaterThanOrEqualTo><ogc:PropertyName>km2</ogc:PropertyName><ogc:Literal>1</ogc:Literal></ogc:PropertyIsGreaterThanOrEqualTo>
            </ogc:Or>
          </ogc:Filter>
          <PolygonSymbolizer>
            <Stroke>
              <CssParameter name="stroke">#1f282d</CssParameter>
              <CssParameter name="stroke-width">1.9</CssParameter>
              <CssParameter name="stroke-linejoin">round</CssParameter>
            </Stroke>
          </PolygonSymbolizer>
        </Rule>
        <VendorOption name="composite-base">true</VendorOption>
        <VendorOption name="composite">source-over, 0.5</VendorOption>
      </FeatureTypeStyle>
      <!-- Lakes and rivers. The line keeps rivers about a pixel wide visible. -->
      <FeatureTypeStyle>
        <Rule>
          <ogc:Filter>
            <ogc:Or>
              <ogc:PropertyIsEqualTo><ogc:PropertyName>kind</ogc:PropertyName><ogc:Literal>river</ogc:Literal></ogc:PropertyIsEqualTo>
              <ogc:And>
                <ogc:PropertyIsEqualTo><ogc:PropertyName>kind</ogc:PropertyName><ogc:Literal>lake</ogc:Literal></ogc:PropertyIsEqualTo>
                <ogc:PropertyIsGreaterThanOrEqualTo><ogc:PropertyName>km2</ogc:PropertyName><ogc:Literal>1</ogc:Literal></ogc:PropertyIsGreaterThanOrEqualTo>
              </ogc:And>
            </ogc:Or>
          </ogc:Filter>
          <PolygonSymbolizer>
            <Fill>
              <CssParameter name="fill">#76838a</CssParameter>
            </Fill>
            <Stroke>
              <CssParameter name="stroke">#76838a</CssParameter>
              <CssParameter name="stroke-width">0.6</CssParameter>
              <CssParameter name="stroke-linejoin">round</CssParameter>
            </Stroke>
          </PolygonSymbolizer>
        </Rule>
      </FeatureTypeStyle>
      <!-- The sea starts a new group, so it isn't blended. -->
      <FeatureTypeStyle>
        <Rule>
          <ogc:Filter>
            <ogc:PropertyIsEqualTo><ogc:PropertyName>kind</ogc:PropertyName><ogc:Literal>sea</ogc:Literal></ogc:PropertyIsEqualTo>
          </ogc:Filter>
          <PolygonSymbolizer>
            <Fill>
              <CssParameter name="fill">#a1aab0</CssParameter>
            </Fill>
            <Stroke>
              <CssParameter name="stroke">#a1aab0</CssParameter>
              <CssParameter name="stroke-width">0.6</CssParameter>
              <CssParameter name="stroke-linejoin">round</CssParameter>
            </Stroke>
          </PolygonSymbolizer>
        </Rule>
        <VendorOption name="composite-base">true</VendorOption>
        <VendorOption name="composite">source-over</VendorOption>
      </FeatureTypeStyle>
    </UserStyle>
  </NamedLayer>
</StyledLayerDescriptor>
