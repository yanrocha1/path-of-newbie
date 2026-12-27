import type { ptApiKeys } from './pt-api-keys'

export const enApiKeys: Record<keyof typeof ptApiKeys, string> = {
  keyAi: 'API key',
  needsKey: 'Your own key from DeepSeek, OpenRouter or Google AI Studio.',
  costKey: 'You pay for what you use',
  keyAiNotice:
    'For those who have a key or want to make one. The company of the key charges you; the app sells no credit.',
  keyWhose: 'Whose key is it?',
  keyPaste: 'Paste the key here',
  keyMake: 'Make the key on the official site',
  keyTest: 'Test',
  keyTestAgain: 'Test again',
  keyTestSays:
    'Testing sends one tiny question (“Hi”) with your key. It only happens when you click.',
  keyKept: 'Saved key: •••• {four}',
  keyKeptShort: 'ends in {four}',
  keyChange: 'Replace',
  keyErase: 'Erase',
  keyEraseSure: 'Erase the key',
  keyBack: 'Back',
  keyUse: 'Use',
  keyAdd: 'Another key',
  keyReading: 'Reading the models of your key…',
  keyTesting: 'Testing with {model}…',
  keyWorks: 'It worked with {model}.',
  keyCannotLock:
    'Windows could not encrypt the key on this PC, so the app did not keep it. Nothing was saved.',
  keyNotAKey: 'This does not look like a key. Copy it again from the site, start to end.',
  keyNotKept: 'I could not save the key. Check the free space on the disk and try again.',
  keyWrong: '{company} did not accept the key. Copy it again from the site or make a new one.',
  keyNoCredit: 'The key is right, but the account has no credit. Add credit on the {company} site.',
  keyLimit: '{company} said the usage limit is over for now. Wait a little and try again.',
  keyOffline: 'I could not reach {company}. Check your internet and try again.',
  keySlow: '{company} took too long to answer. Try again in a little while.',
  keyBusy: 'The {company} service is having trouble now. Try again in a little while.',
  keyNoModel: '{company} no longer has this model. Pick another one below.',
  keyFailed: 'The test did not work and {company} did not say why. Try again.',
  keyNoList: 'The key is saved, but I could not read the list of models. Try again.',
  keyModel: 'Pick the model',
  keyModelPays: 'Only the model you pick is used. The app never changes it by itself.',
  keySuggested: 'suggested',
  keyMoreModels: 'There are more models in Settings, AI accounts.',
  keySearch: 'Search for another model',
  keySearchNone: 'No model with that name.',
  keySafeTitle: 'How the key is kept',
  keySafe:
    'Only on this PC, encrypted by Windows. It goes only to the official address of the company, and no command of the AI gets it.',
  keySafeLimit:
    'What cannot be guaranteed: while the conversation is open, the key is in the memory of the AI’s program. The app blocks the known commands that read it, but another program open under your Windows user could.',
  keyDataGoogle:
    'On free use, Google trains on your questions and people may read them. Send nothing personal.',
  keyDataOpenrouter:
    'Several companies answer. Some models, like the free ones, may keep the conversations and train on them.',
  keyDataDeepseek:
    'Whether conversations are used for training is not confirmed. Send nothing personal.',
  keyDataLink: 'See the official policy',
  keySetup: 'Your API key',
  keySetupNote: 'Say whose it is, paste the key and test it. It takes a minute.',
  keyWait: 'The key or the model is missing, in the step above.',
  keyHere: 'Your key is ready to use.',
  keyStrip: 'The key or the model is missing to go on with this conversation.',
  keyChooseModel: 'Pick a model for your key. The one you used is no longer on the list.',
  keyMissing: 'The key of this conversation is no longer on this PC. Add the key again.',
  keyOpenPage: 'See the key',
  keySpend: 'Conversation spend',
  keyTokens: '{n} tokens in the conversation now',
  keyTokensNone: 'tokens: not informed',
  keyCost: 'about US$ {n}',
  keyCostNone: 'cost not informed',
  keySpendSays:
    'Counted by OpenCode since the conversation began. The exact amount is on the company’s site.'
}
