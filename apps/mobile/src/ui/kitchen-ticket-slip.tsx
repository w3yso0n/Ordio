import { Platform, Text, View } from 'react-native';
import {
  buildKitchenSlip,
  formatItemLines,
  KITCHEN_SLIP_PREVIEW_WIDTH,
  ruleLine,
  type KitchenSlipInput,
} from '@ordio/shared';
import { colors, space } from '../theme';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

/**
 * En la caja web la comanda solo se ve (no imprime): letra mucho más chica para que quepa y se lea bien.
 * En la app (Android/iOS) no cambia nada: ahí el tamaño ya coincide con lo que imprime la térmica.
 */
const WEB = Platform.OS === 'web';
const size = {
  title: WEB ? 11 : 13,
  number: WEB ? 22 : 36,
  numberLine: WEB ? 26 : 40,
  banner: WEB ? 12 : 16,
  meta: WEB ? 10 : 11,
  item: WEB ? 18 : 44,
  itemLine: WEB ? 24 : 52,
  voidItem: WEB ? 15 : 32,
  voidLine: WEB ? 20 : 38,
  itemGap: WEB ? space[6] : space[12],
};

const bannerColors = {
  new: { bg: colors.textPrimary, fg: colors.onBrand },
  extra: { bg: colors.brand, fg: colors.onBrand },
  void: { bg: colors.danger, fg: colors.onBrand },
  change: { bg: colors.warning, fg: colors.onBrand },
} as const;

type Props = {
  payload: KitchenSlipInput;
  compact?: boolean;
};

export function KitchenTicketSlip({ payload, compact }: Props) {
  const blocks = buildKitchenSlip(payload);

  return (
    <View
      style={{
        width: KITCHEN_SLIP_PREVIEW_WIDTH,
        maxWidth: '100%',
        alignSelf: 'center',
        backgroundColor: '#FFFDF8',
        borderWidth: 1,
        borderColor: '#D4D0C8',
        paddingHorizontal: compact ? 10 : 14,
        paddingVertical: compact ? 16 : 24,
      }}
    >
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 6,
          backgroundColor: '#E8E4DC',
          borderTopLeftRadius: 2,
          borderTopRightRadius: 2,
        }}
      />

      {blocks.map((block, index) => {
        switch (block.type) {
          case 'spacer':
            return <View key={`${block.type}-${index}`} style={{ height: block.lines * 10 }} />;
          case 'title':
            return (
              <Text
                key={`${block.type}-${index}`}
                style={{
                  fontFamily: mono,
                  fontSize: size.title,
                  fontWeight: '700',
                  letterSpacing: 2,
                  textAlign: 'center',
                  color: '#1A1A1A',
                }}
              >
                {block.text}
              </Text>
            );
          case 'number':
            return (
              <Text
                key={`${block.type}-${index}`}
                style={{
                  fontFamily: mono,
                  fontSize: size.number,
                  fontWeight: '900',
                  textAlign: 'center',
                  color: '#1A1A1A',
                  lineHeight: size.numberLine,
                  marginTop: 2,
                  marginBottom: space[8],
                }}
              >
                {block.text}
              </Text>
            );
          case 'banner': {
            const tone = bannerColors[block.tone];
            return (
              <View
                key={`${block.type}-${index}`}
                style={{
                  alignSelf: 'center',
                  backgroundColor: tone.bg,
                  paddingHorizontal: 16,
                  paddingVertical: 4,
                  marginBottom: space[8],
                  minWidth: 120,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: size.banner,
                    fontWeight: '800',
                    letterSpacing: 3,
                    textAlign: 'center',
                    color: tone.fg,
                  }}
                >
                  {block.text}
                </Text>
              </View>
            );
          }
          case 'meta':
            return (
              <Text
                key={`${block.type}-${index}`}
                style={{
                  fontFamily: mono,
                  fontSize: size.meta,
                  textAlign: 'center',
                  color: '#666660',
                  marginBottom: space[12],
                }}
              >
                {block.text}
              </Text>
            );
          case 'rule':
            return (
              <Text
                key={`${block.type}-${index}`}
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  color: '#999994',
                  marginVertical: space[8],
                  letterSpacing: -0.5,
                }}
              >
                {ruleLine()}
              </Text>
            );
          case 'item':
            return (
              <View key={`${block.type}-${index}`} style={{ marginBottom: size.itemGap }}>
                {formatItemLines(block.qty, block.name, block.kind).map((row, rowIndex) => (
                  <Text
                    key={rowIndex}
                    style={{
                      fontFamily: mono,
                      fontSize: block.kind === 'void' ? size.voidItem : size.item,
                      fontWeight: block.kind === 'void' ? '600' : '800',
                      color: block.kind === 'void' ? colors.danger : '#1A1A1A',
                      textDecorationLine: block.kind === 'void' ? 'line-through' : 'none',
                      lineHeight: block.kind === 'void' ? size.voidLine : size.itemLine,
                    }}
                  >
                    {row}
                  </Text>
                ))}
              </View>
            );
          default:
            return null;
        }
      })}

      <Text
        style={{
          fontFamily: mono,
          fontSize: 9,
          textAlign: 'center',
          color: '#B0ADA6',
          marginTop: space[12],
        }}
      >
        80 mm · cocina
      </Text>
    </View>
  );
}
