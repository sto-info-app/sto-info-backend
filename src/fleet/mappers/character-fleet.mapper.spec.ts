import { PlatformEntity } from 'src/sto/platform/entities/platform.entity';

import { CharacterFleetMembershipEntity } from '../entities/character-fleet-membership.entity';
import { CharacterFleetProposalEntity } from '../entities/character-fleet-proposal.entity';
import { FleetCommunityEntity } from '../entities/fleet-community.entity';
import { StoFleetEntity } from '../entities/sto-fleet.entity';
import { CharacterFleetMembershipSource } from '../enums/character-fleet-membership-source.enum';
import {
  CharacterFleetProposalState,
  CharacterFleetProposalStatus,
} from '../enums/character-fleet-proposal-status.enum';
import { FleetAudience } from '../enums/fleet-audience.enum';
import { FleetApplicationEntity } from '../recruitment/entities/fleet-application.entity';
import { FleetApplicationRoute } from '../recruitment/enums/fleet-application-route.enum';
import { CharacterFleetMapper } from './character-fleet.mapper';

describe('CharacterFleetMapper', () => {
  const mapper = new CharacterFleetMapper();

  /**
   * Builds the Fleet a membership or proposal names.
   *
   * @param overrides - Fields to change.
   * @returns The Fleet.
   */
  const fleet = (overrides: Partial<StoFleetEntity> = {}): StoFleetEntity =>
    Object.assign(new StoFleetEntity(), {
      id: 'fleet-1',
      exactGameName: 'Sol Defence Force',
      slug: 'sol-defence-force',
      platform: Object.assign(new PlatformEntity(), { name: 'Windows' }),
      community: Object.assign(new FleetCommunityEntity(), {
        name: 'Sol Command',
        slug: 'sol-command',
      }),
      ...overrides,
    });

  describe('the Fleet a record names', () => {
    it('says enough to recognise it and to link to it', () => {
      expect(mapper.toSummaryDto(fleet())).toEqual({
        id: 'fleet-1',
        exactGameName: 'Sol Defence Force',
        slug: 'sol-defence-force',
        platformName: 'Windows',
        platformSegment: 'windows',
        communityName: 'Sol Command',
        communitySlug: 'sol-command',
      });
    });

    /**
     * A Fleet nobody here runs has no Community to name. The pair reads as
     * null rather than as the reserved segment, because the segment is an
     * address and this is a name.
     */
    it('says nothing where there is no Community', () => {
      const summary = mapper.toSummaryDto(fleet({ community: null }));

      expect(summary.communityName).toBeNull();
      expect(summary.communitySlug).toBeNull();
    });
  });

  /**
   * The emblem goes with the Fleet: an owner whose history names a Fleet they
   * can no longer see is sent neither its address nor its description.
   */
  describe('the Fleet a card draws', () => {
    const withEmblem = fleet({
      emblemImageId: 'emblem-1',
      emblemImageAlt: 'A golden sun',
    });

    it('carries the emblem at each size', () => {
      expect(mapper.toCardDto(withEmblem, true)).toEqual({
        ...mapper.toSummaryDto(withEmblem),
        emblemImageAlt: 'A golden sun',
        emblemImageUrls: {
          square100: expect.stringContaining('/emblem-1/square100'),
          square300: expect.stringContaining('/emblem-1/square300'),
        },
      });
    });

    it('sends no emblem of a Fleet the reader may not see', () => {
      expect(mapper.toCardDto(withEmblem, false)).toEqual({
        ...mapper.toSummaryDto(withEmblem),
        emblemImageAlt: null,
        emblemImageUrls: null,
      });
    });

    it('says a Fleet without an emblem has none', () => {
      const card = mapper.toCardDto(
        fleet({ emblemImageId: null, emblemImageAlt: null }),
        true,
      );

      expect(card.emblemImageAlt).toBeNull();
      expect(card.emblemImageUrls).toBeNull();
    });

    it('leaves the emblem out of the bare summary', () => {
      expect(mapper.toSummaryDto(withEmblem)).not.toHaveProperty(
        'emblemImageUrls',
      );
    });
  });

  describe('a membership', () => {
    it('maps exactly the fields the owner is given', () => {
      const membership = Object.assign(new CharacterFleetMembershipEntity(), {
        id: 'membership-1',
        characterId: 'character-1',
        fleet: fleet(),
        validFrom: new Date('2026-01-01T00:00:00.000Z'),
        validTo: null,
        source: CharacterFleetMembershipSource.CONFIRMED_IMPORT,
        visibility: FleetAudience.FLEET_MEMBERS,
        proposalId: 'proposal-1',
        recordedAt: new Date('2026-01-02T00:00:00.000Z'),
      });

      expect(mapper.toMembershipDto(membership, true)).toEqual({
        id: 'membership-1',
        characterId: 'character-1',
        fleet: mapper.toCardDto(fleet(), true),
        validFrom: new Date('2026-01-01T00:00:00.000Z'),
        validTo: null,
        source: CharacterFleetMembershipSource.CONFIRMED_IMPORT,
        visibility: FleetAudience.FLEET_MEMBERS,
        proposalId: 'proposal-1',
        recordedAt: new Date('2026-01-02T00:00:00.000Z'),
      });
    });

    /**
     * The actor, the soft-delete marker and the timestamps stay behind. A
     * column added to the entity later is private until somebody decides
     * otherwise, which matters most on the table holding somebody's history.
     */
    it('leaves the columns nobody asked for behind', () => {
      const membership = Object.assign(new CharacterFleetMembershipEntity(), {
        id: 'membership-1',
        characterId: 'character-1',
        fleet: fleet(),
        validFrom: new Date('2026-01-01Z'),
        validTo: null,
        source: CharacterFleetMembershipSource.MANUAL,
        visibility: FleetAudience.PRIVATE,
        proposalId: null,
        recordedAt: new Date('2026-01-01Z'),
        actorUserId: 'user-1',
        deletedAt: null,
        createdAt: new Date('2026-01-01Z'),
        updatedAt: new Date('2026-01-01Z'),
      });

      expect(Object.keys(mapper.toMembershipDto(membership, true))).not.toEqual(
        expect.arrayContaining([
          'actorUserId',
          'deletedAt',
          'createdAt',
          'updatedAt',
        ]),
      );
    });
  });

  describe('a proposal', () => {
    /**
     * Builds a proposal row.
     *
     * @param overrides - Fields to change.
     * @returns The proposal.
     */
    const proposal = (
      overrides: Partial<CharacterFleetProposalEntity> = {},
    ): CharacterFleetProposalEntity =>
      Object.assign(new CharacterFleetProposalEntity(), {
        id: 'proposal-1',
        characterId: 'character-1',
        fleet: fleet(),
        status: CharacterFleetProposalStatus.PENDING,
        observedAt: new Date('2026-01-01T00:00:00.000Z'),
        raisedAt: new Date('2026-01-02T00:00:00.000Z'),
        expiresAt: new Date('2026-04-02T00:00:00.000Z'),
        answeredAt: null,
        ...overrides,
      });

    it('reports where it stands rather than its stored status', () => {
      const dto = mapper.toProposalDto(
        proposal(),
        true,
        new Date('2026-02-01T00:00:00.000Z'),
      );

      expect(dto).toEqual({
        id: 'proposal-1',
        characterId: 'character-1',
        fleet: mapper.toCardDto(fleet(), true),
        state: CharacterFleetProposalState.PENDING,
        observedAt: new Date('2026-01-01T00:00:00.000Z'),
        raisedAt: new Date('2026-01-02T00:00:00.000Z'),
        expiresAt: new Date('2026-04-02T00:00:00.000Z'),
        answeredAt: null,
        recruitedBy: null,
      });
    });

    it.each([
      FleetApplicationRoute.APPLICATION,
      FleetApplicationRoute.INVITATION,
      FleetApplicationRoute.OPEN_JOIN,
    ])('says recruitment raised it by %s, without naming it', route => {
      const dto = mapper.toProposalDto(
        proposal({
          applicationId: 'application-1',
          application: { route } as FleetApplicationEntity,
        }),
        true,
      );

      expect(dto.recruitedBy).toBe(route);
      expect(dto).not.toHaveProperty('applicationId');
      expect(dto).not.toHaveProperty('application');
    });

    /**
     * The one outcome nobody chose. A reader should not have to compare the
     * deadline themselves to find out the question has closed.
     */
    it('says a lapsed one is expired without anything having swept it', () => {
      const dto = mapper.toProposalDto(
        proposal(),
        true,
        new Date('2026-06-01T00:00:00.000Z'),
      );

      expect(dto.state).toBe(CharacterFleetProposalState.EXPIRED);
    });

    it('judges the deadline against now when no instant is given', () => {
      const dto = mapper.toProposalDto(
        proposal({ expiresAt: new Date('2000-01-01Z') }),
        true,
      );

      expect(dto.state).toBe(CharacterFleetProposalState.EXPIRED);
    });

    it('never says who proposed it', () => {
      const dto = mapper.toProposalDto(
        proposal({ proposedByUserId: 'officer-1' }),
        true,
        new Date('2026-02-01Z'),
      );

      expect(Object.keys(dto)).not.toContain('proposedByUserId');
    });
  });
});
