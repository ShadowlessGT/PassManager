import { describe, expect, it } from 'vitest';
import { suggestCredentials } from './smartImport';

describe('local smart credential grouping', () => {
  it('keeps labeled accounts separate and unselected', () => {
    const { suggestions } = suggestCredentials('Name: Service A\nBenutzername: alice\nPasswort: qa-A!\n\nName: Service B\nE-Mail: bob@example.test\nPasswort: qa-B!');
    expect(suggestions.map(s=>[s.entry.title,s.entry.username,s.entry.email,s.entry.password,s.selected])).toEqual([
      ['Service A','alice','','qa-A!',false],['Service B','','bob@example.test','qa-B!',false]
    ]);
  });
  it('handles headings and repeated fields without overwriting secrets', () => {
    const { suggestions } = suggestCredentials('Service A\nLogin: alice\nPassword: qa-A\nService B\nLogin: bob\nPassword: qa-B\nLogin: carol\nPassword: qa-C');
    expect(suggestions.map(s=>s.entry.password)).toEqual(['qa-A','qa-B','qa-C']);
    expect(suggestions[0].uncertain).toBe(true);
    expect(suggestions[2].entry.title).toBe('');
  });
  it('never pairs across page boundaries or invents a password', () => {
    const { suggestions } = suggestCredentials('Login: alice\fPasswort: qa-B\n\nNot a password\nWebsite: https://example.test');
    expect(suggestions[0].entry.password).toBe('');
    expect(suggestions[1].entry.username).toBe('');
    expect(suggestions.every(s=>!s.selected)).toBe(true);
  });
  it('does not import masked or invalid secrets and preserves punctuation', () => {
    const { suggestions, ignored } = suggestCredentials('Name: A\nUsername: alice\nPassword: *****\nPIN: abc\n\nName: B\nUsername: bob\nPassword: "qa:pass"');
    expect(ignored).toBe(2);
    expect(suggestions[0].entry.password).toBe('');
    expect(suggestions[1].entry.password).toBe('"qa:pass"');
  });
  it('handles labels on separate lines, marks uncertainty and respects limits', () => {
    const { suggestions } = suggestCredentials('Name: Demo\nBenutzername\nalice\nPasswort\nqa-test');
    expect(suggestions[0].entry.password).toBe('qa-test');
    expect(suggestions[0].uncertain).toBe(true);
    expect(()=>suggestCredentials('x'.repeat(200001))).toThrow();
  });
  it('maps OneNote tab-separated tables without mixing rows', () => {
    const { suggestions } = suggestCredentials('Name\tLogin\tPasswort\nA\talice\tqa-A\nB\tbob\tqa-B');
    expect(suggestions.map(s=>[s.entry.title,s.entry.username,s.entry.password])).toEqual([['A','alice','qa-A'],['B','bob','qa-B']]);
    expect(suggestions.every(s=>s.uncertain && !s.selected)).toBe(true);
  });
  it('does not treat arbitrary prose as a credential', () => {
    expect(suggestCredentials('Hello, this is a document.\nA random string.').suggestions).toEqual([]);
  });
});
