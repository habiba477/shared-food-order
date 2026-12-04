// MVVM architecture guard. Reads the real source files and fails when a layer imports something it must not:
//
//   View (screens, pure View components) --> ViewModel --> Repository --> Data source
//                                              \--> Services / shared hooks / utils
//   Models are leaf modules.
//
// Imports are taken from the syntax tree, so comments and strings can never cause false alarms.
// The rule table (and how to add a new screen) is in __tests__/support/architectureRules.js.
import {
  RULES,
  SCREEN_VIEWMODELS,
  checkRule,
  checkSource,
  classify,
  exists,
  listFiles,
  listImports,
  readSource,
} from './support/architectureRules';

const rule = (id) => RULES.find((candidate) => candidate.id === id);

describe('the real project follows the MVVM layering', () => {
  test.each(RULES.map((r) => [r.id, r]))('%s', (_id, r) => {
    const files = r.files();
    expect(files.length).toBeGreaterThan(0); // an empty rule would pass without checking anything
    expect(checkRule(r)).toEqual([]);
  });

  test('every guarded file exists (no typos in the configuration)', () => {
    Object.entries(SCREEN_VIEWMODELS).forEach(([screen, viewModel]) => {
      expect(exists(screen)).toBe(true);
      expect(exists(`${viewModel}.js`)).toBe(true);
    });
  });

  test('each Student 1 screen is wired to its own ViewModel', () => {
    Object.entries(SCREEN_VIEWMODELS).forEach(([screen, viewModel]) => {
      const targets = listImports(readSource(screen)).map((i) => classify(screen, i.specifier).target);
      expect(targets).toContain(viewModel);
      // ...and to no other ViewModel
      const others = targets.filter((t) => t && t.startsWith('src/viewmodels/') && t !== viewModel);
      expect(others).toEqual([]);
    });
  });

  test('ViewModel files follow the naming convention and are all covered by the rule', () => {
    const files = listFiles('src/viewmodels');
    expect(files.length).toBeGreaterThanOrEqual(Object.keys(SCREEN_VIEWMODELS).length);
    files.forEach((file) => expect(file).toMatch(/^src\/viewmodels\/use[A-Za-z]+ViewModel\.js$/));
    expect(rule('viewmodels').files()).toEqual(files);
  });

  test('nothing below the app root depends on App.jsx', () => {
    const offenders = listFiles('src').filter((file) =>
      listImports(readSource(file)).some((i) => i.specifier && classify(file, i.specifier).layer === 'app')
    );
    expect(offenders).toEqual([]);
  });

  test('the only exception granted to a rule is the documented legacy one', () => {
    const exceptions = RULES.flatMap((r) => (r.exceptions ?? []).map((e) => `${e.from} -> ${e.target}`));
    expect(exceptions).toEqual(['src/repositories/restaurantRepository.js -> src/constants/images']);
  });
});

// ---------------------------------------------------------------------------
// The checker itself: prove that it catches violations and does not raise false alarms.
// ---------------------------------------------------------------------------
describe('the checker catches violations (so a green result means something)', () => {
  const screen = 'src/screens/MenuScreen.jsx';
  const viewModel = 'src/viewmodels/useMenuViewModel.js';
  const model = 'src/models/MenuItem.js';
  const repository = 'src/repositories/groupRepository.js';

  const violationsOf = (source, file, id) => checkSource(source, file, rule(id));

  test('a View importing a repository, service, data, util, model or hook', () => {
    [
      "import { fetchMenu } from '../repositories/restaurantRepository';",
      "import { getCurrentCoordinates } from '../services/locationService';",
      "import { providers } from '../data/mockData';",
      "import { formatPrice } from '../utils/format';",
      "import { isItemOrderable } from '../models/MenuItem';",
      "import useAsyncData from '../hooks/useAsyncData';",
    ].forEach((line) => expect(violationsOf(line, screen, 'screens')).toHaveLength(1));
  });

  test('a View importing another View-layer package or the app root', () => {
    expect(violationsOf("import MapView from 'react-native-maps';", screen, 'screens')).toHaveLength(1);
    expect(violationsOf("import App from '../../App';", screen, 'screens')).toHaveLength(1);
  });

  test('a View may import its ViewModel, components, theme, assets and the approved presentation hook', () => {
    const ok = [
      "import { View } from 'react-native';",
      "import { useState } from 'react';",
      "import Card from '../components/Card';",
      "import useMenuViewModel from '../viewmodels/useMenuViewModel';",
      "import { colors } from '../theme/theme';",
      "import { icons } from '../constants/images';",
      "import logo from '../../assets/images/logo-small.jpg';",
      "import useMapLoadState from '../hooks/useMapLoadState';",
    ].join('\n');
    expect(violationsOf(ok, screen, 'screens')).toEqual([]);
  });

  test('a ViewModel importing React Native, components, screens, theme or visual assets', () => {
    [
      "import { View } from 'react-native';",
      "import Card from '../components/Card';",
      "import MenuScreen from '../screens/MenuScreen';",
      "import { colors } from '../theme/theme';",
      "import { icons } from '../constants/images';",
      "import logo from '../../assets/images/logo-small.jpg';",
      "import { providers } from '../data/mockData';",
      "import { Marker } from 'react-native-maps';",
    ].forEach((line) => expect(violationsOf(line, viewModel, 'viewmodels')).toHaveLength(1));
  });

  test('a ViewModel may use React, shared hooks, models, repositories, services and utils', () => {
    const ok = [
      "import { useState } from 'react';",
      "import useAsyncData from '../hooks/useAsyncData';",
      "import { createCuisine } from '../models/Cuisine';",
      "import { fetchMenu } from '../repositories/restaurantRepository';",
      "import { openAppSettings } from '../services/deviceSettings';",
      "import { isRetryable } from '../utils/errors';",
    ].join('\n');
    expect(violationsOf(ok, viewModel, 'viewmodels')).toEqual([]);
  });

  test('a Model importing React, React Native, screens, components or anything but models', () => {
    [
      "import { useState } from 'react';",
      "import { View } from 'react-native';",
      "import MenuScreen from '../screens/MenuScreen';",
      "import Card from '../components/Card';",
      "import { fetchMenu } from '../repositories/restaurantRepository';",
      "import { formatPrice } from '../utils/format';",
    ].forEach((line) => expect(violationsOf(line, model, 'models')).toHaveLength(1));
    expect(violationsOf("import { isRestaurantOrderable } from './Restaurant';", model, 'models')).toEqual([]);
  });

  test('a Repository importing screens, ViewModels, components, hooks or React', () => {
    [
      "import MenuScreen from '../screens/MenuScreen';",
      "import useMenuViewModel from '../viewmodels/useMenuViewModel';",
      "import Card from '../components/Card';",
      "import useAsyncData from '../hooks/useAsyncData';",
      "import { useState } from 'react';",
    ].forEach((line) => expect(violationsOf(line, repository, 'repositories')).toHaveLength(1));
  });

  test('the legacy exception is scoped to one file and one target only', () => {
    const line = "import { cuisineImages } from '../constants/images';";
    expect(violationsOf(line, 'src/repositories/restaurantRepository.js', 'repositories')).toEqual([]);
    expect(violationsOf(line, 'src/repositories/groupRepository.js', 'repositories')).toHaveLength(1);
    expect(violationsOf("import { theme } from '../theme/theme';", 'src/repositories/restaurantRepository.js', 'repositories')).toHaveLength(1);
  });

  test('a presentation component importing a repository, data, service, ViewModel or screen', () => {
    [
      "import { fetchMenu } from '../repositories/restaurantRepository';",
      "import { providers } from '../data/mockData';",
      "import { loadMapsModule } from '../services/mapsConfig';",
      "import useMenuViewModel from '../viewmodels/useMenuViewModel';",
      "import MenuScreen from '../screens/MenuScreen';",
    ].forEach((line) => expect(violationsOf(line, 'src/components/Card.jsx', 'components')).toHaveLength(1));
    expect(violationsOf("import { formatPrice } from '../utils/format';", 'src/components/Card.jsx', 'components')).toEqual([]);
  });

  test('a pure View component may not use screens, ViewModels or services', () => {
    const file = 'src/components/RestaurantMap.jsx';
    expect(violationsOf("import { loadMapsModule } from '../services/mapsConfig';", file, 'pure-view-components')).toHaveLength(1);
    expect(violationsOf("import useX from '../viewmodels/useHomeViewModel';", file, 'pure-view-components')).toHaveLength(1);
    expect(violationsOf("import useMapLoadState from '../hooks/useMapLoadState';", file, 'pure-view-components')).toEqual([]);
  });
});

describe('every way of importing is detected', () => {
  const file = 'src/screens/MenuScreen.jsx';
  const check = (source) => checkSource(source, file, rule('screens'));

  test('require, dynamic import and re-exports', () => {
    expect(check("const r = require('../repositories/restaurantRepository');")).toHaveLength(1);
    expect(check("const r = require(`../repositories/restaurantRepository`);")).toHaveLength(1);
    expect(check("async function f() { return import('../data/mockData'); }")).toHaveLength(1);
    expect(check("export { fetchMenu } from '../repositories/restaurantRepository';")).toHaveLength(1);
    expect(check("export * from '../services/locationService';")).toHaveLength(1);
    expect(check("import '../services/locationService';")).toHaveLength(1);
  });

  test('imports hidden inside functions or JSX files are still found', () => {
    expect(check("function lazy() { return require('../utils/geo'); }")).toHaveLength(1);
    expect(check("import { View } from 'react-native';\nexport default () => <View />;")).toEqual([]);
  });

  test('root aliases (@/, ~/, src/) are resolved like relative imports', () => {
    expect(check("import { fetchMenu } from '@/repositories/restaurantRepository';")).toHaveLength(1);
    expect(check("import { fetchMenu } from '~/repositories/restaurantRepository';")).toHaveLength(1);
    expect(check("import { fetchMenu } from 'src/repositories/restaurantRepository';")).toHaveLength(1);
    expect(check("import useMenuViewModel from '@/viewmodels/useMenuViewModel';")).toEqual([]);
  });

  test('deep relative paths and file extensions are normalised', () => {
    expect(check("import x from '../screens/../repositories/restaurantRepository.js';")).toHaveLength(1);
    expect(check("import x from '../../src/services/mapsConfig';")).toHaveLength(1);
  });

  test('an import that cannot be checked statically is itself a violation', () => {
    expect(check('const name = "../services/x"; const r = require(name);')).toHaveLength(1);
    expect(check('async function f(n) { return import(n); }')).toHaveLength(1);
  });

  test('violations report the file and line number', () => {
    const [message] = check("import { View } from 'react-native';\n\nimport { fetchMenu } from '../repositories/restaurantRepository';");
    expect(message).toMatch(/^src\/screens\/MenuScreen\.jsx:3 /);
    expect(message).toMatch(/repositories/);
  });
});

describe('no false alarms from comments and strings', () => {
  const file = 'src/screens/MenuScreen.jsx';
  const check = (source) => checkSource(source, file, rule('screens'));

  test('imports mentioned in comments are ignored', () => {
    expect(
      check(`// import { fetchMenu } from '../repositories/restaurantRepository';
/* import { providers } from '../data/mockData'; */
/**
 * const x = require('../services/locationService');
 */
import { View } from 'react-native';`)
    ).toEqual([]);
  });

  test('imports mentioned in strings and template literals are ignored', () => {
    expect(
      check(`import { Text } from 'react-native';
const a = "import { fetchMenu } from '../repositories/restaurantRepository'";
const b = 'require("../services/locationService")';
const c = \`import x from '../data/mockData'\`;
const d = \`${'${'}1 + 1} require('../utils/geo')\`;
export default () => <Text>{"import from '../repositories/x'"}</Text>;`)
    ).toEqual([]);
  });

  test('a lookalike identifier is not mistaken for require/import', () => {
    expect(check("const requireAll = (x) => x; requireAll('../repositories/restaurantRepository'); const myImport = 1;")).toEqual([]);
  });

  test('JSX text that looks like code is ignored', () => {
    expect(check("export default () => <Text>import x from '../services/y'</Text>;")).toEqual([]);
  });
});
