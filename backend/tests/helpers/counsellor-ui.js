'use strict';
const fs=require('node:fs'),path=require('node:path'),typescript=require('typescript');
const file=path.resolve(__dirname,'../../../frontend/src/utils/counsellorSubmissions.ts');
const code=typescript.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:typescript.ModuleKind.CommonJS,target:typescript.ScriptTarget.ES2022}}).outputText;
const compiled={exports:{}};
new Function('exports','module',code)(compiled.exports,compiled);
module.exports=compiled.exports;
