import { CHRIS_PREMADES_ID } from "./constants.ts";
import { Settings } from "./settings.ts";

class ChatHandler {
    #settings = new Settings();

    shouldSendToChat({
        effect,
        userId,
        isCreate,
    }: {
        effect: ActiveEffect<Actor>;
        userId: string;
        isCreate: boolean;
    }): boolean {
        if (!(effect.parent instanceof Actor)) return false;
        if (effect.parent.pack) return false;
        if (game.user.id !== this.#getPosterId(effect.parent, userId)) return false;

        const sendChatMessage = this.#settings.sendChatMessage;
        if (sendChatMessage === "onAddOnly" && !isCreate) return false;
        if (sendChatMessage === "onRemoveOnly" && isCreate) return false;

        const isChrisPremadesAura = foundry.utils.getProperty(effect, `flags.${CHRIS_PREMADES_ID}.aura`) === true;
        if (isChrisPremadesAura) return false;

        return true;
    }

    async createChatForEffect({
        effect,
        isCreate,
    }: {
        effect: ActiveEffect<Actor>;
        isCreate: boolean;
    }): Promise<ChatMessage | undefined> {
        const actor = effect.parent;
        const actorName = actor.token ? actor.token.name : actor.name;
        const reason = this.#getReason(effect, isCreate);

        return ChatMessage.create({
            author: game.userId,
            whisper: this.#getChatTargets(actor),
            content: await this.#getChatContent({
                effect,
                reason,
                actorName,
                isCreate,
            }),
        });
    }

    #getReason(effect: ActiveEffect<Actor>, isCreate: boolean): string {
        if (isCreate) return game.i18n.localize("EffectsToChat.AppliedTo");

        const remaining = effect.duration.remaining;
        const isExpired = remaining !== null && remaining <= 0;

        return game.i18n.localize(isExpired ? "EffectsToChat.ExpiredFrom" : "EffectsToChat.RemovedFrom");
    }

    async #getChatContent({
        effect,
        reason,
        actorName,
        isCreate,
    }: {
        effect: ActiveEffect<Actor>;
        reason: string;
        actorName: string;
        isCreate: boolean;
    }): Promise<string> {
        const effectName = game.i18n.localize(effect.name);
        const action = game.i18n.localize("EffectsToChat.HeaderAction", { reason, actor: actorName });
        let message = `<div class="effects-chat-header"><strong>${effectName}</strong> - ${action}</div>`;
        if (
            this.#settings.showEffectDescription === "onAddOrRemove" ||
            (this.#settings.showEffectDescription === "onAddOnly" && isCreate)
        ) {
            const description = await this.#getDescription(effect);
            message += `<hr class="effects-chat-fancy-hr"><div class="effects-chat-description">${description}</div>`;
        }

        return message;
    }

    #getPosterId(actor: Actor, userId: string): string {
        const targets = this.#getChatTargets(actor);
        const canSeeCard = targets.length === 0 || targets.includes(userId);
        if (canSeeCard) return userId;

        return game.users.activeGM?.id ?? userId;
    }

    #getChatTargets(actor: Actor): string[] {
        const minimumRole = this.#settings.chatMessagePermissionAsRoleNumber;
        if (minimumRole === CONST.USER_ROLES.PLAYER) return [];

        const sendToOwner = this.#settings.sendChatToActorOwner;

        return game.users
            .filter((user) => {
                const hasRole = user.role >= minimumRole;
                const ownsActor = actor.testUserPermission(user, "OWNER");

                return hasRole || (sendToOwner && ownsActor);
            })
            .map((user) => user.id);
    }

    async #getDescription(effect: ActiveEffect<Actor>): Promise<string> {
        const description = game.i18n.localize(effect.description || "EffectsToChat.NoDescription");
        return foundry.applications.ux.TextEditor.enrichHTML(description, { relativeTo: effect });
    }
}

export { ChatHandler };
