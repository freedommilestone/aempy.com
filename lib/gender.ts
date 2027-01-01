// Optional, self-reported demographic information. Never use this value as
// an identity/authorization claim, a public profile field, or an ad target.
export const genderOptions=[
 {value:'female',label:'Female'},
 {value:'male',label:'Male'},
 {value:'non_binary',label:'Non-binary'},
 {value:'another',label:'Another identity'}
] as const
export type Gender=typeof genderOptions[number]['value']
export function validGender(value:unknown):value is Gender{
 return genderOptions.some(option=>option.value===value)
}
