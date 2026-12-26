import { expect, test } from 'vitest'
import { isPersonal, mailboxOf, meantEmail } from './signUp.ts'

const mint = { name: 'Mint Saetang', email: 'mint.sae@gmail.com' }

test.each(['mintsaetang', 'mint.sae@gmail.com', 'Saetang2540', 'excusepodium1'])(
  '%s says no more than what others know',
  (password) => expect(isPersonal({ ...mint, password })).toBe(true),
)

test.each(['mint-loves-long-walks', 'แมวกินปลาทูตอนตีสอง', 'four horses drink tea'])(
  '%s is fine',
  (password) => expect(isPersonal({ ...mint, password })).toBe(false),
)

test('a slip in a well-known host is noticed, and other hosts are left alone', () => {
  expect(meantEmail('Mint@gmial.com')).toBe('mint@gmail.com')
  expect(meantEmail('mint@hotmai.com')).toBe('mint@hotmail.com')
  for (const fine of ['mint@gmail.com', 'mint@kmutt.ac.th', 'mint@mail.com.my', 'mint', ''])
    expect(meantEmail(fine)).toBeUndefined()
})

test('addresses that lead to one mailbox count as one', () => {
  expect(mailboxOf('Mint.Tea+game@Gmail.com')).toBe('minttea@gmail.com')
  expect(mailboxOf('minttea@googlemail.com')).toBe('minttea@gmail.com')
  expect(mailboxOf('mint.tea+x@kmutt.ac.th')).toBe('mint.tea@kmutt.ac.th')
})
