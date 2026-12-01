import {
  Bell,
  BookOpen,
  Cat,
  Clock,
  Cloud,
  Coffee,
  Compass,
  CupSoda,
  DoorOpen,
  Fish,
  Flame,
  Flower2,
  Globe,
  Home,
  Key,
  Leaf,
  MapPin,
  Moon,
  Music,
  Pencil,
  Radio,
  Ship,
  Snowflake,
  Sparkles,
  Sun,
  TrainFront,
  Tv,
  Utensils,
  Wifi,
  Wind,
} from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { useClarIATheme } from '@/theme/ThemeContext';
import { normalizeWordKey } from './data';

interface AlphabetIllustrationProps {
  word: string;
  size?: number;
}

/**
 * Ilustrações vetoriais geométricas originais da ClarIA (20 SVGs das 5 vogais)
 * + ícones temáticos limpos para consoantes B–Z + monograma editorial para palavras livres.
 */
export function AlphabetIllustration({ word, size = 72 }: AlphabetIllustrationProps) {
  const { colors, displayFont } = useClarIATheme();
  const key = normalizeWordKey(word);

  const ink = colors.textPrimary;
  const accent = colors.accentCyan;
  const tint = colors.accentCyanSoft;
  const surface = colors.bgSurface;

  const renderEditorialSvg = (): React.ReactNode | null => {
    switch (key) {
      case 'abacaxi':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path
              d="M48 14L41 31H55L48 14Z"
              fill={accent}
              fillOpacity={0.22}
              stroke={accent}
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
            <Path
              d="M35 19L41 33L47 29L35 19Z"
              stroke={accent}
              strokeWidth={2.3}
              strokeLinejoin="round"
            />
            <Path
              d="M61 19L55 33L49 29L61 19Z"
              stroke={accent}
              strokeWidth={2.3}
              strokeLinejoin="round"
            />
            <Rect x={30} y={32} width={36} height={48} rx={18} fill={tint} stroke={ink} strokeWidth={2.75} />
            <Path d="M35 44L61 68M35 58L55 77M41 36L62 56" stroke={ink} strokeWidth={1.8} strokeLinecap="round" opacity={0.55} />
            <Path d="M61 44L35 68M61 58L41 77M55 36L34 56" stroke={ink} strokeWidth={1.8} strokeLinecap="round" opacity={0.55} />
          </Svg>
        );
      case 'agua':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path
              d="M48 16C48 16 26 42.5 26 57C26 69.15 35.85 79 48 79C60.15 79 70 69.15 70 57C70 42.5 48 16 48 16Z"
              fill={tint}
              stroke={ink}
              strokeWidth={2.75}
              strokeLinejoin="round"
            />
            <Path d="M37 56C37 62.5 41.5 67.5 48 68.5" stroke={accent} strokeWidth={3} strokeLinecap="round" />
            <Path d="M22 85H74" stroke={accent} strokeWidth={2.4} strokeLinecap="round" opacity={0.75} />
            <Path d="M34 89H62" stroke={ink} strokeWidth={2} strokeLinecap="round" opacity={0.4} />
          </Svg>
        );
      case 'arvore':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Circle cx={48} cy={34} r={19} fill={tint} stroke={ink} strokeWidth={2.75} />
            <Circle cx={34} cy={45} r={13} fill={tint} stroke={ink} strokeWidth={2.75} />
            <Circle cx={62} cy={45} r={13} fill={tint} stroke={ink} strokeWidth={2.75} />
            <Circle cx={48} cy={36} r={9} fill={accent} fillOpacity={0.2} />
            <Path d="M48 44V80" stroke={ink} strokeWidth={3.2} strokeLinecap="round" />
            <Path d="M48 56L38 48M48 52L58 45" stroke={ink} strokeWidth={2.5} strokeLinecap="round" />
            <Path d="M28 80H68" stroke={accent} strokeWidth={2.5} strokeLinecap="round" />
          </Svg>
        );
      case 'aviao':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path d="M16 74L30 62" stroke={accent} strokeWidth={2.4} strokeLinecap="round" strokeDasharray="4 5" />
            <Path
              d="M77 21C79 23 78.5 27 75.5 30L61 44.5L67 70L61.5 75.5L51.5 54L39.5 66L41 75.5L36.5 80L31.5 68.5L20 63.5L24.5 59L34 60.5L46 48.5L24.5 38.5L30 33L55.5 39L70 24.5C73 21.5 75 19 77 21Z"
              fill={tint}
              stroke={ink}
              strokeWidth={2.6}
              strokeLinejoin="round"
            />
            <Path d="M62 35L70 27" stroke={accent} strokeWidth={2.8} strokeLinecap="round" />
          </Svg>
        );
      case 'estrela':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path
              d="M48 14L57.5 34.5L80 37.5L63.5 53L67.8 75.5L48 64.5L28.2 75.5L32.5 53L16 37.5L38.5 34.5L48 14Z"
              fill={tint}
              stroke={ink}
              strokeWidth={2.75}
              strokeLinejoin="round"
            />
            <Path
              d="M48 14V47M48 47L80 37.5M48 47L67.8 75.5M48 47L28.2 75.5M48 47L16 37.5"
              stroke={accent}
              strokeWidth={1.8}
              strokeLinecap="round"
              opacity={0.7}
            />
            <Circle cx={48} cy={47} r={3.5} fill={accent} />
          </Svg>
        );
      case 'escada':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path d="M18 78H34V63H49V48H64V33H78V78H18Z" fill={tint} stroke={ink} strokeWidth={2.75} strokeLinejoin="round" />
            <Path d="M18 78H34V63H49V48H64V33H78" stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            <Path d="M22 57L62 17" stroke={ink} strokeWidth={2.4} strokeLinecap="round" opacity={0.65} />
            <Path d="M34 45V63M54 25V48" stroke={ink} strokeWidth={2} strokeLinecap="round" opacity={0.45} />
          </Svg>
        );
      case 'espelho':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Rect x={26} y={14} width={44} height={66} rx={22} fill={tint} stroke={ink} strokeWidth={2.75} />
            <Rect x={33} y={21} width={30} height={52} rx={15} stroke={ink} strokeWidth={1.8} opacity={0.55} />
            <Path d="M39 42L53 28M41 53L58 36M48 59L57 50" stroke={accent} strokeWidth={2.6} strokeLinecap="round" />
            <Path d="M22 84H74" stroke={ink} strokeWidth={2.5} strokeLinecap="round" />
          </Svg>
        );
      case 'elefante':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path
              d="M23 76V52C23 36 35 27 50 27H57C67 27 74 34 74 44V58C74 63 77 65 80 65C82.5 65 84 63.5 84 61"
              fill={tint}
              stroke={ink}
              strokeWidth={2.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path d="M23 76H34V61H52V76H63V56" stroke={ink} strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" />
            <Path
              d="M47 33C40 33 36 39 36 46C36 52 40 56 46 56C51 56 54 52 54 46"
              fill={accent}
              fillOpacity={0.16}
              stroke={accent}
              strokeWidth={2.6}
              strokeLinecap="round"
            />
            <Path d="M68 54C71 58 76 59 80 56" stroke={accent} strokeWidth={2.6} strokeLinecap="round" />
            <Path d="M16 76H70" stroke={ink} strokeWidth={2} strokeLinecap="round" opacity={0.35} />
          </Svg>
        );
      case 'ilha':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Circle cx={67} cy={28} r={8} fill={accent} fillOpacity={0.22} stroke={accent} strokeWidth={2.3} />
            <Path d="M44 65C43 52 46 41 51 32" stroke={ink} strokeWidth={2.8} strokeLinecap="round" />
            <Path
              d="M51 32C43 27 34 29 29 35M51 32C46 23 39 19 32 20M51 32C59 26 67 28 72 34M51 32C57 35 62 40 64 46"
              stroke={ink}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            <Path d="M22 70C27 61 37 57 48 57C59 57 69 61 74 70H22Z" fill={tint} stroke={ink} strokeWidth={2.75} strokeLinejoin="round" />
            <Path d="M14 76C22 73 30 79 38 76C46 73 54 79 62 76C70 73 76 78 82 76" stroke={accent} strokeWidth={2.5} strokeLinecap="round" />
            <Path d="M24 83H72" stroke={accent} strokeWidth={2} strokeLinecap="round" opacity={0.45} />
          </Svg>
        );
      case 'igreja':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path d="M48 11V24M42 16H54" stroke={accent} strokeWidth={2.6} strokeLinecap="round" />
            <Path d="M48 24L33 42H63L48 24Z" fill={tint} stroke={ink} strokeWidth={2.6} strokeLinejoin="round" />
            <Path d="M26 49L48 36L70 49V80H26V49Z" fill={tint} stroke={ink} strokeWidth={2.75} strokeLinejoin="round" />
            <Circle cx={48} cy={51} r={5} stroke={accent} strokeWidth={2.3} />
            <Path d="M41 80V67C41 63.13 44.13 60 48 60C51.87 60 55 63.13 55 67V80" stroke={ink} strokeWidth={2.6} />
            <Path d="M18 80H78" stroke={ink} strokeWidth={2.4} strokeLinecap="round" />
          </Svg>
        );
      case 'ima':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path d="M35 20C39 14 57 14 61 20" stroke={accent} strokeWidth={2.2} strokeLinecap="round" strokeDasharray="3 4" />
            <Path d="M41 25C44 21 52 21 55 25" stroke={accent} strokeWidth={2.2} strokeLinecap="round" />
            <Path
              d="M26 30V54C26 66.15 35.85 76 48 76C60.15 76 70 66.15 70 54V30H58V54C58 59.52 53.52 64 48 64C42.48 64 38 59.52 38 54V30H26Z"
              fill={tint}
              stroke={ink}
              strokeWidth={2.75}
              strokeLinejoin="round"
            />
            <Rect x={26} y={30} width={12} height={12} fill={accent} fillOpacity={0.3} stroke={ink} strokeWidth={2.5} />
            <Rect x={58} y={30} width={12} height={12} fill={accent} fillOpacity={0.3} stroke={ink} strokeWidth={2.5} />
          </Svg>
        );
      case 'ioio':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Circle cx={67} cy={20} r={6} stroke={accent} strokeWidth={2.4} />
            <Path d="M62 24C54 30 50 40 49 52" stroke={accent} strokeWidth={2.5} strokeLinecap="round" />
            <Circle cx={52} cy={58} r={22} fill={tint} stroke={ink} strokeWidth={2.4} opacity={0.5} />
            <Circle cx={44} cy={60} r={22} fill={tint} stroke={ink} strokeWidth={2.75} />
            <Circle cx={44} cy={60} r={12} stroke={accent} strokeWidth={2.3} />
            <Circle cx={44} cy={60} r={4.5} fill={ink} />
          </Svg>
        );
      case 'olho':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path
              d="M13 48C21 33 34 25 48 25C62 25 75 33 83 48C75 63 62 71 48 71C34 71 21 63 13 48Z"
              fill={tint}
              stroke={ink}
              strokeWidth={2.75}
              strokeLinejoin="round"
            />
            <Circle cx={48} cy={48} r={14} fill={accent} fillOpacity={0.22} stroke={accent} strokeWidth={2.8} />
            <Circle cx={48} cy={48} r={6} fill={ink} />
            <Circle cx={52.5} cy={43.5} r={2.2} fill={surface} />
          </Svg>
        );
      case 'ovo':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path
              d="M48 16C34 16 25 36 25 54C25 69.5 35.2 79 48 79C60.8 79 71 69.5 71 54C71 36 62 16 48 16Z"
              fill={tint}
              stroke={ink}
              strokeWidth={2.75}
            />
            <Path d="M36 41C34 48 34.5 57 38 64" stroke={accent} strokeWidth={2.8} strokeLinecap="round" />
            <Path d="M31 85H65" stroke={ink} strokeWidth={2.2} strokeLinecap="round" opacity={0.35} />
          </Svg>
        );
      case 'onibus':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Rect x={14} y={28} width={68} height={39} rx={8} fill={tint} stroke={ink} strokeWidth={2.75} />
            <Path
              d="M22 36H72C74.2 36 76 37.8 76 40V50H22V36Z"
              fill={accent}
              fillOpacity={0.18}
              stroke={ink}
              strokeWidth={2.2}
              strokeLinejoin="round"
            />
            <Path d="M39 36V50M57 36V50" stroke={ink} strokeWidth={2.2} />
            <Path d="M15 58H81" stroke={accent} strokeWidth={2.5} />
            <Circle cx={31} cy={68} r={8} fill={surface} stroke={ink} strokeWidth={2.75} />
            <Circle cx={31} cy={68} r={2.8} fill={accent} />
            <Circle cx={66} cy={68} r={8} fill={surface} stroke={ink} strokeWidth={2.75} />
            <Circle cx={66} cy={68} r={2.8} fill={accent} />
            <Path d="M12 79H84" stroke={ink} strokeWidth={2} strokeLinecap="round" opacity={0.35} />
          </Svg>
        );
      case 'oculos':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path d="M12 45L19 45M77 45L84 45" stroke={ink} strokeWidth={2.75} strokeLinecap="round" />
            <Circle cx={32} cy={50} r={14} fill={tint} stroke={ink} strokeWidth={2.8} />
            <Circle cx={64} cy={50} r={14} fill={tint} stroke={ink} strokeWidth={2.8} />
            <Path d="M46 49C47 46 49 46 50 49" stroke={ink} strokeWidth={2.8} strokeLinecap="round" />
            <Path d="M26 44L32 38M58 44L64 38" stroke={accent} strokeWidth={2.5} strokeLinecap="round" />
          </Svg>
        );
      case 'uva':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path d="M48 14V28" stroke={ink} strokeWidth={2.6} strokeLinecap="round" />
            <Path
              d="M48 21C55 15 64 16 67 22C61 25 53 25 48 21Z"
              fill={accent}
              fillOpacity={0.24}
              stroke={accent}
              strokeWidth={2.2}
              strokeLinejoin="round"
            />
            <Circle cx={37} cy={37} r={7.5} fill={tint} stroke={ink} strokeWidth={2.5} />
            <Circle cx={48} cy={37} r={7.5} fill={tint} stroke={ink} strokeWidth={2.5} />
            <Circle cx={59} cy={37} r={7.5} fill={tint} stroke={ink} strokeWidth={2.5} />
            <Circle cx={42.5} cy={49.5} r={7.5} fill={tint} stroke={ink} strokeWidth={2.5} />
            <Circle cx={53.5} cy={49.5} r={7.5} fill={tint} stroke={ink} strokeWidth={2.5} />
            <Circle cx={48} cy={62} r={7.5} fill={accent} fillOpacity={0.22} stroke={ink} strokeWidth={2.5} />
            <Circle cx={48} cy={74} r={6.5} fill={tint} stroke={ink} strokeWidth={2.5} />
          </Svg>
        );
      case 'urso':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path
              d="M21 75V52C21 40 29 33 41 33C46 33 50 31 55 31C62 31 67 34 71 39L79 42C81 43 82 45 81 47L78 51C76 53 73 53 70 53L67 75H57V62H36V75H21Z"
              fill={tint}
              stroke={ink}
              strokeWidth={2.75}
              strokeLinejoin="round"
            />
            <Circle cx={62} cy={31} r={4.2} fill={surface} stroke={ink} strokeWidth={2.5} />
            <Path d="M30 43C38 38 49 38 59 38" stroke={accent} strokeWidth={2.4} strokeLinecap="round" />
            <Path d="M16 75H76" stroke={ink} strokeWidth={2} strokeLinecap="round" opacity={0.35} />
          </Svg>
        );
      case 'universo':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Circle cx={48} cy={48} r={17} fill={tint} stroke={ink} strokeWidth={2.75} />
            <Ellipse
              cx={48}
              cy={48}
              rx={34}
              ry={11}
              rotation={-24}
              origin="48, 48"
              stroke={accent}
              strokeWidth={2.8}
            />
            <Path d="M23 24V32M19 28H27" stroke={ink} strokeWidth={2.2} strokeLinecap="round" />
            <Path d="M74 64V72M70 68H78" stroke={accent} strokeWidth={2.2} strokeLinecap="round" />
            <Circle cx={71} cy={24} r={2.5} fill={ink} />
            <Circle cx={25} cy={70} r={2.2} fill={accent} />
          </Svg>
        );
      case 'unha':
        return (
          <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
            <Path
              d="M29 82V42C29 27.64 37.5 18 48 18C58.5 18 67 27.64 67 42V82"
              fill={tint}
              stroke={ink}
              strokeWidth={2.75}
              strokeLinecap="round"
            />
            <Rect x={35} y={25} width={26} height={33} rx={12} fill={surface} stroke={ink} strokeWidth={2.5} />
            <Path d="M39 51C42 47.5 54 47.5 57 51" stroke={accent} strokeWidth={2.6} strokeLinecap="round" />
            <Path d="M38 33C42 30 54 30 58 33" stroke={accent} strokeWidth={2.2} strokeLinecap="round" opacity={0.7} />
            <Path d="M38 69H58M42 75H54" stroke={ink} strokeWidth={2} strokeLinecap="round" opacity={0.4} />
          </Svg>
        );
      default:
        return null;
    }
  };

  const editorialSvg = renderEditorialSvg();
  if (editorialSvg) {
    return <View style={[styles.wrap, { width: size, height: size }]}>{editorialSvg}</View>;
  }

  const iconSize = Math.round(size * 0.56);
  const renderContextualIcon = (): React.ReactNode | null => {
    switch (key) {
      case 'barco':
      case 'navio':
        return <Ship size={iconSize} color={accent} />;
      case 'cafe':
      case 'xicara':
        return <Coffee size={iconSize} color={accent} />;
      case 'casa':
      case 'quarto':
      case 'sala':
        return <Home size={iconSize} color={accent} />;
      case 'chave':
        return <Key size={iconSize} color={accent} />;
      case 'copo':
      case 'jarra':
        return <CupSoda size={iconSize} color={accent} />;
      case 'dia':
      case 'sol':
        return <Sun size={iconSize} color={accent} />;
      case 'lua':
        return <Moon size={iconSize} color={accent} />;
      case 'flor':
      case 'jardim':
        return <Flower2 size={iconSize} color={accent} />;
      case 'folha':
      case 'horta':
        return <Leaf size={iconSize} color={accent} />;
      case 'garfo':
      case 'faca':
        return <Utensils size={iconSize} color={accent} />;
      case 'gato':
        return <Cat size={iconSize} color={accent} />;
      case 'gelo':
      case 'neve':
        return <Snowflake size={iconSize} color={accent} />;
      case 'harpa':
      case 'violao':
      case 'musica':
        return <Music size={iconSize} color={accent} />;
      case 'hora':
      case 'relogio':
        return <Clock size={iconSize} color={accent} />;
      case 'lapis':
        return <Pencil size={iconSize} color={accent} />;
      case 'livro':
      case 'jornal':
      case 'escola':
        return <BookOpen size={iconSize} color={accent} />;
      case 'mapa':
        return <MapPin size={iconSize} color={accent} />;
      case 'nuvem':
        return <Cloud size={iconSize} color={accent} />;
      case 'peixe':
        return <Fish size={iconSize} color={accent} />;
      case 'porta':
        return <DoorOpen size={iconSize} color={accent} />;
      case 'radio':
        return <Radio size={iconSize} color={accent} />;
      case 'sino':
        return <Bell size={iconSize} color={accent} />;
      case 'tela':
        return <Tv size={iconSize} color={accent} />;
      case 'trem':
        return <TrainFront size={iconSize} color={accent} />;
      case 'vela':
        return <Flame size={iconSize} color={accent} />;
      case 'vento':
        return <Wind size={iconSize} color={accent} />;
      case 'wifi':
        return <Wifi size={iconSize} color={accent} />;
      case 'web':
        return <Globe size={iconSize} color={accent} />;
      case 'farol':
        return <Compass size={iconSize} color={accent} />;
      default:
        return null;
    }
  };

  const contextualIcon = renderContextualIcon();
  if (contextualIcon) {
    return (
      <View
        style={[
          styles.iconBadge,
          {
            width: size,
            height: size,
            borderRadius: Math.round(size * 0.28),
            backgroundColor: tint,
            borderColor: colors.accentCyanBorder,
          },
        ]}
      >
        {contextualIcon}
      </View>
    );
  }

  const initial = word.trim().charAt(0).toLocaleUpperCase('pt-BR');
  return (
    <View
      style={[
        styles.iconBadge,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.28),
          backgroundColor: tint,
          borderColor: colors.accentCyanBorder,
        },
      ]}
    >
      {initial ? (
        <Text
          style={{
            color: accent,
            fontFamily: displayFont('extrabold'),
            fontSize: Math.round(size * 0.44),
          }}
        >
          {initial}
        </Text>
      ) : (
        <Sparkles size={iconSize} color={accent} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
});
