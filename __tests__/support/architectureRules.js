import { parse } from '@babel/parser';
import fs from 'fs';
import path from 'path';

export const ROOT = path.resolve(__dirname, '..', '..');
export const SCREEN_VIEWMODELS = {
  'src/screens/LoginScreen.jsx': 'src/viewmodels/useLoginViewModel',
  'src/screens/SignUpScreen.jsx': 'src/viewmodels/useSignUpViewModel',
  'src/screens/HomeScreen.jsx': 'src/viewmodels/useHomeViewModel',
  'src/screens/BrowseRestaurantsScreen.jsx': 'src/viewmodels/useBrowseRestaurantsViewModel',
  'src/screens/NearbyRestaurantsScreen.jsx': 'src/viewmodels/useNearbyRestaurantsViewModel',
  'src/screens/ProviderDiscoveryScreen.jsx': 'src/viewmodels/useProviderDiscoveryViewModel',
  'src/screens/RestaurantDetailsScreen.jsx': 'src/viewmodels/useRestaurantDetailsViewModel',
  'src/screens/MenuScreen.jsx': 'src/viewmodels/useMenuViewModel',
  'src/screens/CreateGroupOrderScreen.jsx': 'src/viewmodels/useCreateGroupOrderViewModel',
  'src/screens/JoinGroupOrderScreen.jsx': 'src/viewmodels/useJoinGroupOrderViewModel',
  'src/screens/GroupOrderDetailsScreen.jsx': 'src/viewmodels/useGroupOrderDetailsViewModel',
  'src/screens/ParticipantsInvitationsScreen.jsx': 'src/viewmodels/useParticipantsInvitationsViewModel',
  'src/screens/ShoppingCartScreen.jsx': 'src/viewmodels/useShoppingCartViewModel',
  'src/screens/GroupOrderSummaryScreen.jsx': 'src/viewmodels/useGroupOrderSummaryViewModel',
  'src/screens/DeliveryAddressScreen.jsx': 'src/viewmodels/useDeliveryAddressViewModel',
  'src/screens/OrderTrackingScreen.jsx': 'src/viewmodels/useOrderTrackingViewModel',
  'src/screens/OrderHistoryScreen.jsx': 'src/viewmodels/useOrderHistoryViewModel',
  'src/screens/MyGroupsScreen.jsx': 'src/viewmodels/useMyGroupsViewModel',
  'src/screens/UserProfileScreen.jsx': 'src/viewmodels/useProfileViewModel',
  'src/screens/SettingsScreen.jsx': 'src/viewmodels/useSettingsViewModel',
  'src/screens/NotificationsScreen.jsx': 'src/viewmodels/useNotificationsViewModel',
  'src/screens/ComplaintsScreen.jsx': 'src/viewmodels/useComplaintViewModel',
  'src/screens/SavedAddressesScreen.jsx': 'src/viewmodels/useSavedAddressesViewModel',
};
export const PURE_VIEW_COMPONENTS = [
  'src/components/RestaurantMap.jsx',
  'src/components/RestaurantLocationMap.jsx',
];
export const PRESENTATION_HOOKS = ['src/hooks/useMapLoadState'];

export const RULES = [
  {
    id: 'screens',
    title: 'Screens are Views: they talk to their ViewModel, never to data, services or business logic',
    files: () => Object.keys(SCREEN_VIEWMODELS),
    allowLayers: ['components', 'viewmodels', 'theme', 'constants'],
    allowPackages: ['react', 'react-native'],
    allowFiles: PRESENTATION_HOOKS,
    allowAssets: true,
  },
  {
    id: 'pure-view-components',
    title: 'Pure View components receive everything through props',
    files: () => PURE_VIEW_COMPONENTS,
    allowLayers: ['components', 'theme', 'constants'],
    allowPackages: ['react', 'react-native'],
    allowFiles: PRESENTATION_HOOKS,
    allowAssets: true,
  },
  {
    id: 'viewmodels',
    title: 'ViewModels contain no UI: no React Native, components, screens, theme or visual assets',
    files: () => listFiles('src/viewmodels'),
    allowLayers: ['hooks', 'models', 'repositories', 'services', 'utils'],
    allowPackages: ['react'],
    allowAssets: false,
  },
  {
    id: 'models',
    title: 'Models are leaf modules: plain data and validation, no React and no upper layers',
    files: () => listFiles('src/models'),
    allowLayers: ['models'],
    allowPackages: [],
    allowAssets: false,
  },
  {
    id: 'repositories',
    title: 'Repositories are data boundaries and never depend on screens, ViewModels or presentation components',
    files: () => listFiles('src/repositories'),
    allowLayers: ['repositories', 'data', 'models', 'services', 'utils'],
    allowPackages: [],
    allowAssets: false,
    exceptions: [
      {
        from: 'src/repositories/restaurantRepository.js',
        target: 'src/constants/images',
        reason:
          'legacy synchronous getCuisines() returns cuisine artwork; the sync API must stay unchanged for other modules',
      },
    ],
  },
  {
    id: 'components',
    title: 'Presentation components never import repositories, data, services, ViewModels or screens',
    files: () => listFiles('src/components'),
    forbidLayers: ['repositories', 'data', 'services', 'viewmodels', 'screens'],
  },
];

function walk(node, visit) {
  if (Array.isArray(node)) {
    node.forEach((child) => walk(child, visit));
    return;
  }
  if (!node || typeof node !== 'object' || typeof node.type !== 'string') return;
  visit(node);
  Object.keys(node).forEach((key) => {
    if (key === 'loc' || key === 'extra') return;
    walk(node[key], visit);
  });
}

function staticString(node) {
  if (!node) return null;
  if (node.type === 'StringLiteral') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0 && node.quasis.length === 1) {
    return node.quasis[0].value.cooked;
  }
  return null;
}

export function listImports(source) {
  const ast = parse(source, { sourceType: 'module', plugins: ['jsx'] });
  const found = [];

  walk(ast.program, (node) => {
    switch (node.type) {
      case 'ImportDeclaration':
        found.push({ specifier: node.source.value, kind: 'import', line: node.loc.start.line });
        break;
      case 'ExportNamedDeclaration':
      case 'ExportAllDeclaration':
        if (node.source) found.push({ specifier: node.source.value, kind: 're-export', line: node.loc.start.line });
        break;
      case 'ImportExpression':
        found.push({ specifier: staticString(node.source), kind: 'dynamic-import', line: node.loc.start.line });
        break;
      case 'CallExpression':
        if (node.callee.type === 'Import') {
          found.push({ specifier: staticString(node.arguments[0]), kind: 'dynamic-import', line: node.loc.start.line });
        } else if (node.callee.type === 'Identifier' && node.callee.name === 'require') {
          found.push({ specifier: staticString(node.arguments[0]), kind: 'require', line: node.loc.start.line });
        }
        break;
      default:
    }
  });

  return found;
}

const ASSET_EXTENSION = /\.(png|jpe?g|gif|webp|bmp|ico|svg|ttf|otf|woff2?|mp3|mp4|wav|mov)$/i;

function packageName(specifier) {
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

export function classify(fromFile, specifier) {
  if (ASSET_EXTENSION.test(specifier)) return { type: 'asset', specifier };

  let target = null;
  if (specifier.startsWith('.')) {
    target = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier));
  } else if (specifier.startsWith('@/') || specifier.startsWith('~/')) {
    target = `src/${specifier.slice(2)}`;
  } else if (specifier.startsWith('src/')) {
    target = specifier;
  }

  if (target === null) return { type: 'package', name: packageName(specifier), specifier };

  const withoutExtension = target.replace(/\.(jsx?|json)$/, '');
  let layer = 'other';
  if (withoutExtension.startsWith('..')) layer = 'outside-project';
  else if (withoutExtension.startsWith('src/')) layer = withoutExtension.split('/')[1];
  else if (/^App(\/|$)/.test(withoutExtension)) layer = 'app';
  else if (withoutExtension.startsWith('assets/')) layer = 'assets';

  return { type: 'project', target: withoutExtension, layer, specifier };
}

export function checkSource(source, filename, rule) {
  const violations = [];

  listImports(source).forEach(({ specifier, kind, line }) => {
    const where = `${filename}:${line}`;

    if (specifier === null) {
      violations.push(`${where} non-static ${kind}: cannot be checked, use a literal module name`);
      return;
    }

    const info = classify(filename, specifier);

    if (info.type === 'asset') {
      if (rule.allowAssets === false) violations.push(`${where} imports a visual asset (${specifier})`);
      return;
    }

    if (info.type === 'package') {
      if (rule.allowPackages && !rule.allowPackages.includes(info.name)) {
        violations.push(`${where} imports package "${info.name}" (allowed: ${rule.allowPackages.join(', ') || 'none'})`);
      }
      return;
    }
    const excepted = (rule.exceptions ?? []).some((e) => e.from === filename && e.target === info.target);
    const fileAllowed = (rule.allowFiles ?? []).includes(info.target);
    if (excepted || fileAllowed) return;

    if (rule.forbidLayers) {
      if (rule.forbidLayers.includes(info.layer)) {
        violations.push(`${where} imports ${info.target} (layer "${info.layer}" is forbidden here)`);
      }
    } else if (!rule.allowLayers.includes(info.layer)) {
      violations.push(
        `${where} imports ${info.target} (layer "${info.layer}"; allowed layers: ${rule.allowLayers.join(', ')})`
      );
    }
  });

  return violations;
}

export function readSource(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
}

export function exists(relativePath) {
  return fs.existsSync(path.join(ROOT, relativePath));
}

export function listFiles(relativeDir) {
  const out = [];
  const absolute = path.join(ROOT, relativeDir);
  if (!fs.existsSync(absolute)) return out;
  fs.readdirSync(absolute, { withFileTypes: true }).forEach((entry) => {
    const rel = path.posix.join(relativeDir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(rel));
    else if (/\.jsx?$/.test(entry.name)) out.push(rel);
  });
  return out.sort();
}

export function checkRule(rule) {
  return rule.files().flatMap((file) => checkSource(readSource(file), file, rule));
}
