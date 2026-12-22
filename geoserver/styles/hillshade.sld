<?xml version="1.0" encoding="UTF-8"?>
<StyledLayerDescriptor version="1.0.0" xmlns="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc">
  <NamedLayer>
    <Name>hillshade</Name>
    <UserStyle>
      <!-- The climate raster is drawn first, at full strength. Lighten it by 15%, then multiply the hillshade over it. -->
      <FeatureTypeStyle>
        <Rule>
          <RasterSymbolizer>
            <ColorMap>
              <ColorMapEntry color="#ffffff" quantity="0" opacity="0.15"/>
              <ColorMapEntry color="#ffffff" quantity="256" opacity="0.15"/>
            </ColorMap>
          </RasterSymbolizer>
        </Rule>
      </FeatureTypeStyle>
      <FeatureTypeStyle>
        <Rule>
          <RasterSymbolizer/>
        </Rule>
        <VendorOption name="composite">multiply</VendorOption>
      </FeatureTypeStyle>
    </UserStyle>
  </NamedLayer>
</StyledLayerDescriptor>
