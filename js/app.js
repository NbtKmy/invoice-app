import { readFirstSheet, writeWorkbook } from './xlsx-io.js';
import { convertInvoice } from './convert.js';
import { ConversionError } from './errors.js';
import { detectLang, t } from './i18n.js';
import { createStore } from './storage.js';

const $ = (id) => document.getElementById(id);

const KEY_LANG = 'invoiceApp.lang';
const KEY_FUND = 'invoiceApp.fund';
const KEY_VENDOR = 'invoiceApp.vendor';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function openStore() {
  try {
    return createStore(window.localStorage);
  } catch {
    return createStore(undefined); // localStorage へのアクセス自体が拒否される場合
  }
}

const store = openStore();
const state = {
  lang: detectLang(navigator.language, store.get(KEY_LANG)),
  outcome: null, // { kind: 'ok', result, bytes } | { kind: 'error', error }
  generation: 0, // 入力が変わるたびに増やす。変換中に入力が変わったら、遅れて届いた結果は捨てる
};

const inputs = { file: $('file'), date: $('date'), fundCode: $('fund'), vendorAccount: $('vendor') };

function missingFields() {
  const values = {
    file: inputs.file.files.length > 0,
    date: inputs.date.value !== '',
    fundCode: inputs.fundCode.value.trim() !== '',
    vendorAccount: inputs.vendorAccount.value.trim() !== '',
  };
  return Object.keys(values).filter((key) => !values[key]);
}

function errorText(error) {
  if (error instanceof ConversionError) {
    const params = { ...error.params };
    if (error.code === 'missingInput') params.field = t(state.lang, `field.${params.field}`);
    return t(state.lang, `error.${error.code}`, params);
  }
  console.error(error);
  return t(state.lang, 'error.unexpected');
}

function renderResult(result) {
  const number = (n) => n.toLocaleString(state.lang === 'ja' ? 'ja-JP' : 'en-US');
  $('summary').textContent = t(state.lang, 'result.summary', {
    count: number(result.summary.bookCount),
    total: number(result.summary.total),
    shipment: number(result.summary.shipment),
  });

  const missing = result.warnings.filter((w) => w.type === 'missingPo');
  $('warnings-box').hidden = missing.length === 0;
  $('warnings-header').textContent = t(state.lang, 'result.missingPoHeader', { n: missing.length });
  $('warnings').replaceChildren(...missing.map((w) => {
    const li = document.createElement('li');
    li.textContent = t(state.lang, 'result.missingPoItem', { line: w.lineNumber, title: w.title });
    return li;
  }));

  // 年を補った注文番号: 過去の年の注文が混じっていないか人が確かめる
  const yearFilled = result.warnings.filter((w) => w.type === 'yearFilled');
  $('year-box').hidden = yearFilled.length === 0;
  $('year-header').textContent = t(state.lang, 'result.yearFilledHeader', { n: yearFilled.length });
  $('year-list').replaceChildren(...yearFilled.map((w) => {
    const li = document.createElement('li');
    const key = w.known ? 'result.yearFilledItem' : 'result.yearUnknownItem';
    li.textContent = t(state.lang, key, { line: w.lineNumber, po: w.po, title: w.title });
    return li;
  }));

  const multiple = result.warnings.find((w) => w.type === 'multipleInvoiceNumbers');
  $('notices').textContent = multiple
    ? t(state.lang, 'warn.multipleInvoiceNumbers', { values: multiple.values.join(', ') })
    : '';
}

function render() {
  document.documentElement.lang = state.lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(state.lang, el.dataset.i18n);
  $('lang-toggle').textContent = t(state.lang, 'langToggle');

  const file = inputs.file.files[0];
  $('file-name').textContent = file ? file.name : t(state.lang, 'fileNone');

  const missing = missingFields();
  $('convert').disabled = missing.length > 0;
  const list = new Intl.ListFormat(state.lang, { type: 'conjunction' });
  $('hint').textContent = missing.length === 0 ? '' : t(state.lang, 'hint.missing', {
    field: list.format(missing.map((key) => t(state.lang, `field.${key}`))),
  });

  const outcome = state.outcome;
  $('error').textContent = outcome?.kind === 'error' ? errorText(outcome.error) : '';
  $('result').hidden = outcome?.kind !== 'ok';
  if (outcome?.kind === 'ok') renderResult(outcome.result);
}

function inputsChanged() {
  state.generation += 1;
  state.outcome = null; // 古い結果の DL ボタンを残さない
  render();
}

function download(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: XLSX_MIME }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'result.xlsx';
  document.body.append(link);
  link.click();
  link.remove();
  // Safari / Firefox は click の直後に URL を無効にするとダウンロードに失敗することがある
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function readFileBytes(file) {
  try {
    return new Uint8Array(await file.arrayBuffer());
  } catch {
    // 選択後にファイルが書き換えられた場合など (Chrome: NotReadableError)
    throw new ConversionError('unreadableFile');
  }
}

async function convert() {
  const generation = state.generation;
  const file = inputs.file.files[0];
  const opts = {
    date: inputs.date.value,
    fundCode: inputs.fundCode.value,
    vendorAccount: inputs.vendorAccount.value,
  };
  let outcome;
  try {
    const result = convertInvoice(readFirstSheet(await readFileBytes(file)), opts);
    outcome = { kind: 'ok', result, bytes: writeWorkbook(result.rows) };
  } catch (error) {
    outcome = { kind: 'error', error };
  }
  if (generation !== state.generation) return; // 変換中に入力が変わった: 古い結果は出さない
  state.outcome = outcome;
  render();
}

inputs.fundCode.value = store.get(KEY_FUND) ?? '';
inputs.vendorAccount.value = store.get(KEY_VENDOR) ?? '';

// 同じファイルを (Excel で直してから) 選び直しても change が発火するように、選択のたびに空に戻す
inputs.file.addEventListener('click', () => {
  inputs.file.value = '';
  inputsChanged();
});
inputs.file.addEventListener('change', inputsChanged);
inputs.date.addEventListener('input', inputsChanged);
inputs.fundCode.addEventListener('input', () => {
  store.set(KEY_FUND, inputs.fundCode.value.trim());
  inputsChanged();
});
inputs.vendorAccount.addEventListener('input', () => {
  store.set(KEY_VENDOR, inputs.vendorAccount.value.trim());
  inputsChanged();
});

// 共有 PC などで、保存したファンドコードとベンダーアカウントを消す
$('forget').addEventListener('click', () => {
  store.remove(KEY_FUND);
  store.remove(KEY_VENDOR);
  inputs.fundCode.value = '';
  inputs.vendorAccount.value = '';
  inputsChanged();
});

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (missingFields().length === 0) convert();
});
$('download').addEventListener('click', () => {
  if (state.outcome?.kind === 'ok') download(state.outcome.bytes);
});
$('lang-toggle').addEventListener('click', () => {
  state.lang = state.lang === 'ja' ? 'en' : 'ja';
  store.set(KEY_LANG, state.lang);
  render();
});

const dropzone = $('dropzone');
dropzone.addEventListener('dragover', (event) => {
  event.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (event) => {
  event.preventDefault();
  dropzone.classList.remove('dragover');
  if (event.dataTransfer.files.length > 0) {
    inputs.file.files = event.dataTransfer.files;
    inputsChanged();
  }
});

render();
