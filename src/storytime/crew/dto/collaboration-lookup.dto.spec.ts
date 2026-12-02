import { validateDto } from '../../../utils/testing/dto-validation.util';
import { InvitableStoriesQueryDto } from '../../arcs/dto/invitable-story.dto';
import { InviteArcCollaboratorDto } from '../../arcs/dto/invite-arc-collaborator.dto';
import { CreditableMembersQueryDto } from './creditable-member.dto';
import { InviteCollaboratorDto } from './invite-collaborator.dto';

/**
 * The request shapes that name a member or a Story without an identifier.
 *
 * Nobody outside the server can know a member's or a Story's identifier, so
 * collaboration names members by username and finds Stories by title or link
 * (sc-1526).
 */
describe.each([
  ['InviteCollaboratorDto', InviteCollaboratorDto],
  ['InviteArcCollaboratorDto', InviteArcCollaboratorDto],
] as const)('%s Validation', (_name, cls) => {
  it('should accept a username', async () => {
    const { errors } = await validateDto(cls, { username: 'captain.picard' });

    expect(errors).toHaveLength(0);
  });

  it('should trim the username', async () => {
    const { dto } = await validateDto(cls, { username: '  captain.picard ' });

    expect(dto.username).toBe('captain.picard');
  });

  it('should leave a username that is not a string for the validators', async () => {
    const { errors } = await validateDto(cls, { username: 42 });

    expect(errors[0].constraints).toHaveProperty('isString');
  });

  it('should reject a blank username, saying what to do', async () => {
    const { errors } = await validateDto(cls, { username: '   ' });

    expect(errors[0].constraints?.isNotEmpty).toBe(
      'Name the member you want to invite.',
    );
  });

  it('should reject a username longer than any member can have', async () => {
    const { errors } = await validateDto(cls, { username: 'a'.repeat(51) });

    expect(errors[0].constraints).toHaveProperty('maxLength');
  });

  // The old shape. Refused rather than ignored, so a client still sending an
  // identifier finds out at once.
  it('should reject a user identifier', async () => {
    const { errors } = await validateDto(cls, {
      userId: 'e6d3a1b2-0000-4000-8000-000000000002',
    });

    expect(
      errors.map(error => error.property).sort((a, b) => a.localeCompare(b)),
    ).toEqual(['userId', 'username']);
  });
});

describe('CreditableMembersQueryDto Validation', () => {
  it('should trim the search', async () => {
    const { dto, errors } = await validateDto(CreditableMembersQueryDto, {
      search: ' pic ',
    });

    expect(errors).toHaveLength(0);
    expect(dto.search).toBe('pic');
  });

  it('should leave a search that is not a string for the validators', async () => {
    const { errors } = await validateDto(CreditableMembersQueryDto, {
      search: 42,
    });

    expect(errors[0].constraints).toHaveProperty('isString');
  });
});

describe('InvitableStoriesQueryDto Validation', () => {
  it('should accept part of a title', async () => {
    const { errors } = await validateDto(InvitableStoriesQueryDto, {
      search: 'long way',
    });

    expect(errors).toHaveLength(0);
  });

  it('should accept a link to a Story', async () => {
    const { errors } = await validateDto(InvitableStoriesQueryDto, {
      search: 'https://startrekonline.info/storytime/stories/the-long-way-home',
    });

    expect(errors).toHaveLength(0);
  });

  it('should trim the search', async () => {
    const { dto } = await validateDto(InvitableStoriesQueryDto, {
      search: '  long way ',
    });

    expect(dto.search).toBe('long way');
  });

  it('should require a search', async () => {
    const { errors } = await validateDto(InvitableStoriesQueryDto, {});

    expect(errors[0].constraints).toHaveProperty('isString');
  });

  it('should leave a search that is not a string for the validators', async () => {
    const { errors } = await validateDto(InvitableStoriesQueryDto, {
      search: 42,
    });

    expect(errors[0].constraints).toHaveProperty('isString');
  });

  // A single letter would match most of the site and tell the curator nothing.
  it('should reject a search shorter than two characters', async () => {
    const { errors } = await validateDto(InvitableStoriesQueryDto, {
      search: ' a ',
    });

    expect(errors[0].constraints).toHaveProperty('minLength');
  });

  it('should reject a search longer than any link', async () => {
    const { errors } = await validateDto(InvitableStoriesQueryDto, {
      search: 'a'.repeat(501),
    });

    expect(errors[0].constraints).toHaveProperty('maxLength');
  });
});
