import { describe, it, expect } from 'vitest'
import { ttsErrorText } from './ttsError.js'

const QUOTA = '{"error":"ElevenLabs error 401: {\\"detail\\":{\\"type\\":\\"invalid_request\\",\\"code\\":\\"quota_exceeded\\",\\"message\\":\\"This request exceeds your quota of 10000. You have 0 credits remaining, while 91 credits are required for this request.\\",\\"status\\":\\"quota_exceeded\\"}}"}'

describe('ttsErrorText — причина сбоя озвучки по-человечески', () => {
  it('кончились кредиты: сколько осталось, сколько нужно, лимит', () => {
    const t = ttsErrorText(502, QUOTA)
    expect(t).toMatch(/закончились кредиты: осталось 0, на эту реплику нужно 91 \(лимит 10000 за период\)/)
    expect(t).not.toMatch(/detail|\{/)
    expect(ttsErrorText(502, QUOTA, 'mia')).toMatch(/ElevenLabs Мии/)
  })
  it('ключ, голос, перегрузка, не админ, неизвестное', () => {
    expect(ttsErrorText(502, '{"error":"ElevenLabs error 401: {\\"detail\\":{\\"status\\":\\"invalid_api_key\\"}}"}')).toMatch(/Ключ .* не подходит/)
    expect(ttsErrorText(502, '{"error":"ElevenLabs error 404: {\\"detail\\":{\\"status\\":\\"voice_not_found\\"}}"}')).toMatch(/Голос не найден/)
    expect(ttsErrorText(429, '')).toMatch(/повторите через минуту/)
    expect(ttsErrorText(403, '{"error":"forbidden"}')).toMatch(/только администратору/)
    expect(ttsErrorText(502, '{"error":"ElevenLabs error 400: {\\"detail\\":{\\"message\\":\\"Text is too long\\"}}"}')).toBe('ElevenLabs: Text is too long')
    expect(ttsErrorText(500, 'boom')).toMatch(/Сервер озвучки не ответил \(500\)/)
  })
  it('голос не найден у аккаунта, у которого заняли кредиты: сказано, чей голос и где его нет', () => {
    const t = ttsErrorText(502, '{"error":"ElevenLabs error 404: {\\"detail\\":{\\"status\\":\\"voice_not_found\\"}}"}', null, 'mia')
    expect(t).toMatch(/Голос Мии не найден в аккаунте Пита/); expect(t).toMatch(/Занять кредиты/)
  })
})
