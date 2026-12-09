function fastfetch
    # fastfetch >= 2.65 prints logo and info on the same lines. lolcat advances
    # its rainbow per line, so that drags the text back to the logo's colours.
    # The first perl stage rebuilds the 2.63 layout lolcat was tuned on: all
    # logo lines first, then a cursor jump back up, then each info line after a
    # cursor jump right. Everything from lolcat onward is the original.
    # Tighter rows while fastfetch is on screen. Row height is a whole-window
    # setting in alacritty, so shrink only this window (ALACRITTY_WINDOW_ID),
    # and undo it as soon as the next command starts.
    if set -q ALACRITTY_WINDOW_ID; and test "$TERM" = alacritty; and command -q alacritty
        if alacritty msg config 'font.offset.y=-2' 2>/dev/null
            function __fastfetch_restore_rows --on-event fish_preexec
                functions -e __fastfetch_restore_rows
                alacritty msg config --reset 2>/dev/null
            end
        end
    end
    command fastfetch --pipe false --separator (printf ': \x01') \
        | perl -e '
            my @l = <STDIN>; chomp @l;
            my $esc = qr/\e\[[0-9;?]*[A-Za-z]/;
            sub vis { my $s = shift; $s =~ s/$esc//g; $s }
            my $C;
            for (@l) {
                if (/^(.*?)\x01/) { my $p = vis($1); if ($p =~ /^(.*  )\S/s) { $C = length $1; last } }
            }
            unless (defined $C) { print "$_\n" for @l; exit }
            my (@left, @right);
            for my $s (@l) {
                my ($i, $n) = (0, 0);
                while ($n < $C && $i < length $s) {
                    if (substr($s, $i) =~ /^($esc)/) { $i += length $1; next }
                    $i++; $n++;
                }
                push @left, substr($s, 0, $i); push @right, substr($s, $i);
            }
            my $H = 0;
            for my $j (0 .. $#left) { $H = $j + 1 if vis($left[$j]) =~ /\S/ }
            print "$left[$_]\n" for 0 .. $H - 1;
            for my $j (0 .. $#right) {
                print(($j == 0 && $H ? "\e[${H}A" : ""), "\e[${C}C", $right[$j], "\n");
            }
        ' \
        | lolcat -f --spread=20 --truecolor --seed=44191498 \
        | perl -pe '
            if (/^(.*?)\x01(.*)$/) {
                my ($k, $v) = ($1, $2);
                $k =~ s/\e\[[0-9;]*m//g;
                $v =~ s{(\([^)]*%[^)]*\))}{
                    my $w = $1;
                    $w =~ s/\e\[[0-9;]*m//g;
                    "\e[37m$w\e[0m"
                }ge;
                $_ = "\e[37m$k\e[0m$v\n";
            }
        '
end
