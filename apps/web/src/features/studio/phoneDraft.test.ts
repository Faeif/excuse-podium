import { StoryPhone } from '@ep/contracts'
import { expect, test } from 'vitest'
import { draftOf, messagesFrom, phoneFrom } from './phoneDraft.ts'

test('a chat is typed one message a line, with who wrote it and when', () => {
  expect(messagesFrom('อยู่ไหน [22:09]\n> ห้องสมุด\n\n  >  จริงๆ [22:10]\n')).toEqual([
    { text: 'อยู่ไหน', at: '22:09' },
    { mine: true, text: 'ห้องสมุด' },
    { mine: true, text: 'จริงๆ', at: '22:10' },
  ])
})

test('a phone comes out of the form the way it went in', () => {
  const phone = StoryPhone.parse({
    owner: 'ต้น',
    lock: { code: '2209', hint: 'เวลาที่ไฟดับ' },
    chats: [
      { with: 'ป้า', portrait: 'avatar.m1-boy', messages: [{ mine: true, text: 'ครับ', at: '9' }] },
    ],
    photos: [{ picture: 'backdrop.dorm-night', text: '' }],
    calls: [{ with: 'แม่', kind: 'missed', at: 'เมื่อวาน' }],
    notes: [{ title: 'ลับ', text: 'ห้ามลืม' }],
  })
  expect(phoneFrom(draftOf(phone), 'ใครสักคน')).toEqual(phone)
})

test('half a form is still a phone, without the empty parts', () => {
  const draft = draftOf(undefined)
  expect(
    phoneFrom(
      {
        ...draft,
        code: '12',
        chats: [
          { with: '', talk: 'x'.repeat(500) },
          { with: 'ใคร', talk: ' \n' },
        ],
        calls: [{ with: ' ', at: '', kind: 'in' }],
        notes: [{ title: '', text: '' }],
      },
      'ใครสักคน',
    ),
  ).toEqual({
    owner: 'ใครสักคน',
    chats: [{ with: 'ใครสักคน', messages: [{ text: 'x'.repeat(200) }] }],
    photos: [],
    calls: [],
    notes: [],
  })
})
