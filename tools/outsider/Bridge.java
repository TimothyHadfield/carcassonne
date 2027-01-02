// Lets JCloisterZone 4.6.1 (https://github.com/farin/JCloisterZone, AGPL-3.0) host a game between its own LegacyAiPlayer and
// a player on stdin/stdout. Our own text, it only calls their public classes; their program is fetched on the GitHub
// computer when the match runs and is never part of this repo. This one file is under AGPL-3.0 as well.
//   in:  G <seed> <seat of their computer>          start a game
//        P <x> <y> <rotation> <location mask or 0>   our whole turn
//   out: T <seat> <tile> <x rotation list free> ...  see say() below
import com.jcloisterzone.Expansion;
import com.jcloisterzone.Player;
import com.jcloisterzone.action.*;
import com.jcloisterzone.ai.player.LegacyAiPlayer;
import com.jcloisterzone.board.*;
import com.jcloisterzone.board.pointer.FeaturePointer;
import com.jcloisterzone.config.Config;
import com.jcloisterzone.game.*;
import com.jcloisterzone.game.phase.*;
import com.jcloisterzone.game.state.*;
import com.jcloisterzone.wsio.message.*;
import io.vavr.collection.HashMap;
import io.vavr.collection.Map;
import java.io.*;

public class Bridge {
    static PrintStream out = System.out;
    static GameStatePhaseReducer reducer;
    static GameState state;

    static boolean over() { return GameOverPhase.class.equals(state.getPhase()) || state.getPlayerActions() == null; }
    static String scores() { return state.getPlayers().getScore().get(0).getPoints() + " " + state.getPlayers().getScore().get(1).getPoints(); }

    public static void main(String[] a) throws Exception {
        System.setOut(System.err);   // whatever they print must not mix with the answers
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        for (String l; (l = in.readLine()) != null;) { String[] w = l.trim().split(" "); if (w[0].equals("G")) game(Long.parseLong(w[1]), Integer.parseInt(w[2]), in); }
    }

    static void game(long seed, int theirs, BufferedReader in) throws Exception {
        Map<Expansion, Integer> exp = HashMap.of(Expansion.BASIC, 1);
        Map<Rule, Object> rules = Rule.getDefaultRules();
        GameSetup setup = new GameSetup(exp, GameSetup.getCapabilitiesForExpansionsAndRules(exp, rules), rules);
        PlayerSlot[] slots = new PlayerSlot[2];
        for (int i = 0; i < 2; i++) { slots[i] = new PlayerSlot(i); slots[i].setNickname("p" + i); slots[i].setSerial(i + 1); slots[i].setState(PlayerSlot.SlotState.OWN); }
        reducer = new GameStatePhaseReducer(setup, seed);
        GameStateBuilder b = new GameStateBuilder(setup, slots, new Config());
        state = b.createReadyState(b.createInitialState());
        Phase first = reducer.getFirstPhase();
        state = state.setPhase(first.getClass());
        state = reducer.applyStepResult(first.enter(state));
        LegacyAiPlayer ai = new LegacyAiPlayer();
        ai.onGameStart(setup, state.getPlayers().getPlayer(theirs));
        while (!over()) {
            int seat = state.getTurnPlayer().getIndex(), turn = state.getPlacedTiles().size();
            StringBuilder gone = new StringBuilder("-");
            for (Tile t : state.getDiscardedTiles()) gone.append(",").append(t.getId());
            // whose turn, the tile drawn, the scores so far, tiles left in the bag, tiles set aside
            out.println("T " + seat + " " + state.getDrawnTile().getId() + " " + scores() + " " + state.getTilePack().totalSize() + " " + gone); out.flush();
            if (seat == theirs) {
                long t0 = System.nanoTime(); String place = null; int mask = 0;
                while (!over() && state.getTurnPlayer().getIndex() == seat && (place == null || state.getPlacedTiles().size() == turn + 1)) {
                    WsInGameMessage m = ai.apply(state);
                    if (m instanceof PlaceTileMessage) { PlaceTileMessage p = (PlaceTileMessage) m; place = p.getPosition().x + " " + p.getPosition().y + " " + p.getRotation().ordinal(); }
                    if (m instanceof DeployMeepleMessage) mask = ((DeployMeepleMessage) m).getPointer().getLocation().getMask();
                    state = reducer.apply(state, m);
                }
                out.println("P " + place + " " + mask + " " + (System.nanoTime() - t0) / 1000000); out.flush();
            } else {
                String[] w = in.readLine().trim().split(" ");
                Position pos = new Position(Integer.parseInt(w[1]), Integer.parseInt(w[2])); int mask = Integer.parseInt(w[4]);
                state = reducer.apply(state, new PlaceTileMessage(state.getDrawnTile().getId(), Rotation.values()[Integer.parseInt(w[3])], pos));
                while (!over() && state.getTurnPlayer().getIndex() == seat && state.getPlacedTiles().size() == turn + 1) {
                    WsInGameMessage m = null;
                    for (PlayerAction<?> act : state.getPlayerActions().getActions()) {
                        if (act instanceof ConfirmAction) m = ((ConfirmAction) act).select(Boolean.TRUE);
                        if (act instanceof MeepleAction && mask != 0) for (FeaturePointer fp : ((MeepleAction) act).getOptions()) if (fp.getPosition().equals(pos) && fp.getLocation().getMask() == mask) { m = ((MeepleAction) act).select(fp); mask = 0; break; }
                    }
                    if (m == null) { if (mask != 0) throw new IllegalStateException("no such meeple spot: " + String.join(" ", w)); m = new PassMessage(); }
                    state = reducer.apply(state, m);
                }
            }
        }
        out.println("E " + scores()); out.flush();
    }
}
