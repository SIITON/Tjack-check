#!/bin/sh
set -eu
rev=edb0d9db6731067ec50ce619ff372b463bc4dd5d
net=nn-1a298aa575a0.nnue
mkdir -p /build /stockfish-source
cd /stockfish-source
curl -fLSs --retry 3 "https://codeload.github.com/official-stockfish/Stockfish/tar.gz/$rev" -o source.tar.gz
echo '4fc20699a5ecf7883b036ce180020f5e57979623ad719fd2a52839209521581b  source.tar.gz' | sha256sum -c -
tar -xzf source.tar.gz -C /build --strip-components=1
cp /build/Copying.txt /build/AUTHORS /build/README.md .
curl -fLSs --retry 3 "https://media.githubusercontent.com/media/official-stockfish/networks/master/$net" -o "$net"
echo "1a298aa575a085434d29027978dc36867fe9c5bcea9376654b7a8eba1e52dfc2  $net" | sha256sum -c -
cp "$net" /build/src/
cd /build/src
make help
make net ARCH=x86-64
make -j2 build ARCH=x86-64
echo compiler | ./stockfish | tee /stockfish-source/compiler.txt
install -m 755 stockfish /usr/local/bin/stockfish
