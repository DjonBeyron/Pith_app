import { describe, it, expect } from 'vitest'
import { bundleZip, BUNDLE_FILES, BUNDLE_LAUNCHER } from './localTtsBundle.js'
import { LAUNCHER_NEED } from '../../../shared/lib/localTts/localTtsControl.js'
import { crc32 } from '../../../shared/lib/zipStore.js'

describe('установщик озвучки на ПК (архив из вкладки)', () => {
  it('в архиве всё, что нужно для установки, и файлы не пустые', () => {
    expect(Object.keys(BUNDLE_FILES)).toEqual(['install.bat', 'install.py', 'uninstall.bat', 'launcher.py', 'launcher_update.py', 'server.py', 'engine.py', 'presets.py', 'align.py', 'polish.py', 'requirements.txt', 'README.md',
      'moss_ctl.py', 'moss_install.py', 'moss_server.py', 'moss_engine.py', 'moss_data.py', 'moss_train.py', 'moss_patch.py', 'moss_design.py', 'moss_pool.py', 'disk_probe.py', 'moss_requirements.txt'])
    for (const [name, text] of Object.entries(BUNDLE_FILES)) expect(text.length, name).toBeGreaterThan(20)
    expect(BUNDLE_FILES['install.bat']).toContain('install.py')
    expect([...BUNDLE_FILES['install.bat']].every(c => c.charCodeAt(0) < 128)).toBe(true) // батник только латиницей: кириллица в .bat на части Windows ломает разбор
    expect(BUNDLE_FILES['install.py']).toContain('launcher.py')
    expect(BUNDLE_FILES['install.bat']).toContain('python install 3.12') // Python нет — батник ставит свой сам, а не просит человека
    expect(BUNDLE_FILES['install.bat'].split('\r\n').length).toBeGreaterThan(20); expect(BUNDLE_FILES['install.bat'].replace(/\r\n/g, '')).not.toContain('\n')
    expect(BUNDLE_FILES['server.py']).toContain('import presets')
    expect(BUNDLE_FILES['launcher.py']).toContain('import moss_ctl') // пускатель без модуля MOSS не стартует — он обязан быть в архиве
    expect(BUNDLE_FILES['launcher.py']).toContain('import launcher_update')
    for (const name of Object.keys(BUNDLE_FILES)) expect(name, 'обновление из вкладки принимает только такие имена').toMatch(/^[A-Za-z0-9_]+\.(py|txt|bat|md)$/)
    expect(BUNDLE_FILES['moss_requirements.txt']).toContain('transformers==5.0.0')
    expect(BUNDLE_LAUNCHER).toBe(LAUNCHER_NEED) // подняли VERSION в launcher.py — поднимите и LAUNCHER_NEED: по нему вкладка зовёт обновить установщик
  })
  it('zip корректный: подписи, число файлов, имена с папкой', () => {
    const z = bundleZip(); const v = new DataView(z.buffer)
    expect(v.getUint32(0, true)).toBe(0x04034b50)
    expect(v.getUint32(z.length - 22, true)).toBe(0x06054b50)
    expect(v.getUint16(z.length - 22 + 10, true)).toBe(23)
    expect(new TextDecoder().decode(z.slice(30, 30 + 27))).toBe('pithy-local-tts/install.bat')
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
})
