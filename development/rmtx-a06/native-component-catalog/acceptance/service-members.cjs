// SPDX-License-Identifier: Apache-2.0
'use strict';
// Public delegated native service surfaces. Empty DOM categories confer no DOM grant.
module.exports = {
  "schema": "xtend.rmtx.native-service-members.v1",
  "apiVersion": "1.0.0",
  "members": {
    "xtend-state": {
      "attributes": [],
      "slotsAndOwnership": [
        "owner",
        "foreignOwner",
        "generation"
      ],
      "classicCompatibility": [
        "sharedImplementation",
        "managedIsolation"
      ],
      "browserLifecycle": [],
      "properties": [
        "get",
        "snapshot"
      ],
      "commands": [
        "set",
        "remove",
        "batchUpdate",
        "dispose"
      ],
      "events": [
        "subscribe",
        "subscribe.release"
      ],
      "state": [
        "scopedValues",
        "foreignKeys",
        "notifications",
        "revokedOwner"
      ],
      "resources": [
        "state.read",
        "state.write",
        "state.subscribe"
      ]
    },
    "x-utils": {
      "attributes": [],
      "slotsAndOwnership": [
        "owner",
        "foreignOwner",
        "generation"
      ],
      "classicCompatibility": [
        "sharedImplementation",
        "managedIsolation"
      ],
      "browserLifecycle": [],
      "properties": [],
      "commands": [
        "hexToRgb",
        "contrastColor",
        "formatDate",
        "formatNumber",
        "deepClone",
        "setAria",
        "runUiTransition"
      ],
      "events": [],
      "state": [
        "pureData",
        "scopedEffects",
        "foreignRoot",
        "revokedOwner"
      ],
      "resources": [
        "utils.format",
        "utils.effects"
      ]
    },
    "xtend-i18n": {
      "attributes": [],
      "slotsAndOwnership": [
        "owner",
        "foreignOwner",
        "generation"
      ],
      "classicCompatibility": [
        "sharedImplementation",
        "managedIsolation"
      ],
      "browserLifecycle": [],
      "properties": [
        "xtendI18nBoundaryContract",
        "stateAdapterContract",
        "xtendRouterAdapterContract",
        "xtendComponentLabelContracts",
        "getLocale",
        "getLabelRecord",
        "snapshot",
        "snapshotDiagnostics"
      ],
      "commands": [
        "configure",
        "registerLabels",
        "loadLocale",
        "setLocale",
        "applyLabels",
        "bindComponent",
        "connectState",
        "connectRouter",
        "dispose"
      ],
      "events": [
        "xtend-i18n-diagnostic",
        "xtend-i18n-labels-loaded",
        "xtend-i18n-labels-applied",
        "xtend-i18n-locale-changing",
        "xtend-i18n-locale-changed",
        "xtend-i18n-error"
      ],
      "state": [
        "scopedLocale",
        "foreignRoot",
        "labelDataOnly",
        "revokedOwner"
      ],
      "resources": [
        "i18n.read",
        "i18n.locale",
        "i18n.labels"
      ]
    },
    "x-theme": {
      "attributes": [],
      "slotsAndOwnership": [
        "owner",
        "foreignOwner",
        "generation"
      ],
      "classicCompatibility": [
        "sharedImplementation",
        "managedIsolation"
      ],
      "browserLifecycle": [],
      "properties": [
        "get",
        "getCurrentTheme",
        "getAvailableThemes",
        "getAvailableDensities",
        "getDensity",
        "getThemeRegistry",
        "getDesignTokens",
        "getDesignTokenContract",
        "getTokenAliasLayer",
        "getA11yProfile",
        "getMotionContrastPolicy",
        "getPerformanceProfile",
        "getRmtMetadata",
        "getComponentNetworkContext",
        "getThemeContext",
        "snapshotPerformance",
        "getA11yPreferences",
        "getMotionPreference",
        "getContrastPreference",
        "hasExternalCSS"
      ],
      "commands": [
        "toggleDarkMode",
        "setTheme",
        "setDensity",
        "set",
        "setVariable",
        "setThemeVariable",
        "registerTheme",
        "loadExternalTheme",
        "removeExternalTheme",
        "dispose"
      ],
      "events": [
        "subscribe",
        "subscribe.release",
        "theme-changed",
        "theme-density-changed",
        "theme-variable-changed",
        "theme-preference-changed"
      ],
      "state": [
        "scopedTheme",
        "foreignRoot",
        "controlledPreferences",
        "revokedOwner"
      ],
      "resources": [
        "theme.read",
        "theme.write"
      ]
    }
  }
};
