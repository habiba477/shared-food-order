
import { StyleSheet, Text, View } from 'react-native';
import {
  colors,
  radius,
  spacing,
  typography,
} from '../theme/theme';
import OpenStreetMapView from './OpenStreetMapView';

export default function RestaurantLocationMap({
  mapAvailable,
  coordinate,
  title,
  approximate = false,
}) {
  if (!mapAvailable || !coordinate) return null;

  return (
    <View style={styles.container}>
      <View style={styles.mapWrap}>
        <OpenStreetMapView
          center={coordinate}
          zoom={15}
          interactive={false}
          markers={[
            {
              id: 'restaurant',
              coordinate,
              title,
            },
          ]}
        />
      </View>

      {approximate ? (
        <Text style={styles.approximateNotice}>
          Approximate area location
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.lg,
  },
  mapWrap: {
    height: 180,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  approximateNotice: {
    ...typography.label,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
});
