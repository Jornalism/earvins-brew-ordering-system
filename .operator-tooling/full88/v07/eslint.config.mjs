import js from '@eslint/js';
import globals from 'globals';
import parser from '@typescript-eslint/parser';
import ts from '@typescript-eslint/eslint-plugin';
export default [
 {ignores:['node_modules/**','input-v06/**','dist/**','evidence/**']},
 js.configs.recommended,
 {files:['**/*.mjs','**/*.ts'],languageOptions:{ecmaVersion:2023,sourceType:'module',globals:globals.node}},
 {files:['**/*.ts'],languageOptions:{parser},plugins:{'@typescript-eslint':ts},rules:{...ts.configs.recommended.rules,'no-undef':'off','@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_'}]}}
];
